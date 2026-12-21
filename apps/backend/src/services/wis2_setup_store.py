"""WIS2 setup storage and derived view (FR-097) [Corpus: dissemination-posture §4, §5, Key Findings 5-6].

Stores the centre details, what to publish and the catalogue text per
operator. No credential is stored and nothing connects to a WIS2 node.

Derived fields:

- ``topics``: WMO aviation topic leaves exist only for ``metar`` and ``taf``
  (``origin/a/wis2/{centre-id}/data/recommended/weather/aviation/{leaf}``).
  Aviation data on WIS2 is *recommended*, never core, so topics always use
  ``recommended``.
- ``topics_missing``: SPECI and SIGMET have no WMO leaf yet.
- ``warnings``: a saved ``core`` data policy is flagged.
"""

from __future__ import annotations

from typing import Final, cast

from sqlalchemy import Engine, delete, select

from .dissemination_prep_db import iso, upsert, utc_now, wis2_setups

CORE_WARNING: Final[str] = "Aviation data on WIS2 should be recommended, not core."
CENTRE_ID_WARNING: Final[str] = "Add your centre-id to build the topics."
_LEAF: Final[dict[str, str]] = {"metar_speci": "metar", "taf": "taf"}
_NO_LEAF: Final[dict[str, tuple[str, str]]] = {
    "metar_speci": ("speci", "WMO has no WIS2 topic for SPECI yet."),
    "sigmet": ("sigmet", "WMO has no WIS2 topic for SIGMET yet."),
}


def default_publish() -> dict[str, object]:
    """Return the default ``publish`` block.

    Returns
    -------
    dict[str, object]
        No products, IWXXM and TAC, all stations.
    """
    return {"products": [], "format": "iwxxm_tac", "stations": "all"}


def default_catalogue() -> dict[str, object]:
    """Return the default ``catalogue`` block.

    Returns
    -------
    dict[str, object]
        Empty text with the ``recommended`` data policy.
    """
    return {"title": "", "data_policy": "recommended", "description": ""}


def _defaults() -> dict[str, object]:
    """Return the stored fields of a setup nobody has saved yet.

    Returns
    -------
    dict[str, object]
        Empty centre, default publish and catalogue blocks.
    """
    return {
        "centre_name": "",
        "country": "",
        "centre_id": "",
        "contact_email": "",
        "publish": default_publish(),
        "catalogue": default_catalogue(),
        "updated_at": None,
    }


def topic_for(centre_id: str, leaf: str) -> str:
    """Return a WIS2 aviation topic.

    Parameters
    ----------
    centre_id : str
        WIS2 centre-id.
    leaf : str
        ``metar`` or ``taf``.

    Returns
    -------
    str
        Topic text.
    """
    return f"origin/a/wis2/{centre_id}/data/recommended/weather/aviation/{leaf}"


def _topics(centre_id: str, products: list[str]) -> tuple[list[str], list[dict[str, str]]]:
    """Return built topics and products without a WMO leaf.

    Parameters
    ----------
    centre_id : str
        WIS2 centre-id (may be empty).
    products : list[str]
        Chosen products.

    Returns
    -------
    tuple[list[str], list[dict[str, str]]]
        Topics, and ``{"product", "note"}`` entries.
    """
    topics = [topic_for(centre_id, _LEAF[name]) for name in products if name in _LEAF and centre_id]
    missing = [{"product": _NO_LEAF[name][0], "note": _NO_LEAF[name][1]} for name in products if name in _NO_LEAF]
    return topics, missing


def _steps(data: dict[str, object], products: list[str], catalogue: dict[str, object]) -> dict[str, str]:
    """Return the state of each setup step.

    Parameters
    ----------
    data : dict[str, object]
        Stored setup fields.
    products : list[str]
        Chosen products.
    catalogue : dict[str, object]
        Catalogue block.

    Returns
    -------
    dict[str, str]
        ``centre``, ``connection``, ``publish`` and ``catalogue`` states.
    """
    centre_done = all(data[key] for key in ("centre_name", "country", "centre_id", "contact_email"))
    catalogue_done = bool(catalogue.get("title")) and bool(catalogue.get("description"))
    return {
        "centre": "done" if centre_done else "todo",
        "connection": "not_connected",
        "publish": "done" if products else "todo",
        "catalogue": "done" if catalogue_done else "optional",
    }


def view(data: dict[str, object]) -> dict[str, object]:
    """Build the response body from stored fields.

    Parameters
    ----------
    data : dict[str, object]
        Stored setup fields (or defaults).

    Returns
    -------
    dict[str, object]
        Setup with ``topics``, ``topics_missing``, ``steps``, ``warnings``,
        ``connected`` and ``credentials_collected``.
    """
    publish = dict(cast("dict[str, object]", data["publish"]))
    catalogue = dict(cast("dict[str, object]", data["catalogue"]))
    products = [str(item) for item in cast("list[object]", publish["products"])]
    centre_id = str(data["centre_id"])
    topics, missing = _topics(centre_id, products)
    warnings: list[str] = []
    if catalogue.get("data_policy") == "core":
        warnings.append(CORE_WARNING)
    if products and not centre_id:
        warnings.append(CENTRE_ID_WARNING)
    return {
        "centre_name": data["centre_name"],
        "country": data["country"],
        "centre_id": centre_id,
        "contact_email": data["contact_email"],
        "publish": publish,
        "catalogue": catalogue,
        "topics": topics,
        "topics_missing": missing,
        "steps": _steps(data, products, catalogue),
        "connected": False,
        "credentials_collected": False,
        "warnings": warnings,
        "updated_at": data["updated_at"],
    }


def load(engine: Engine, user_id: str) -> dict[str, object]:
    """Return the caller's stored setup fields, or defaults.

    Parameters
    ----------
    engine : Engine
        Database.
    user_id : str
        Owner.

    Returns
    -------
    dict[str, object]
        Stored fields with ``updated_at`` as ISO text (``None`` when unsaved).
    """
    stmt = select(wis2_setups).where(wis2_setups.c.user_id == user_id)
    with engine.connect() as conn:
        row = conn.execute(stmt).mappings().first()
    if row is None:
        return _defaults()
    data = dict(row)
    data.pop("user_id")
    data["updated_at"] = iso(data["updated_at"])
    return data


def save(engine: Engine, user_id: str, changes: dict[str, object]) -> dict[str, object]:
    """Create or change the caller's setup.

    Parameters
    ----------
    engine : Engine
        Database.
    user_id : str
        Owner.
    changes : dict[str, object]
        Checked fields the caller sent.

    Returns
    -------
    dict[str, object]
        Stored fields after the change.
    """
    now = utc_now()
    base = {key: value for key, value in _defaults().items() if key != "updated_at"}
    with engine.begin() as conn:
        upsert(
            conn,
            wis2_setups,
            keys=("user_id",),
            values={"user_id": user_id, **base, **changes, "updated_at": now},
            changes={**changes, "updated_at": now},
        )
    return load(engine, user_id)


def remove(engine: Engine, user_id: str) -> None:
    """Delete the caller's setup (no error when there is none).

    Parameters
    ----------
    engine : Engine
        Database.
    user_id : str
        Owner.
    """
    with engine.begin() as conn:
        conn.execute(delete(wis2_setups).where(wis2_setups.c.user_id == user_id))


__all__ = [
    "CENTRE_ID_WARNING",
    "CORE_WARNING",
    "default_catalogue",
    "default_publish",
    "load",
    "remove",
    "save",
    "topic_for",
    "view",
]
