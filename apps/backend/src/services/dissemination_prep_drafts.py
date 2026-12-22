"""Owner-scoped draft bulletins (FR-096) [Corpus: api] [Corpus: dissemination-posture §1, §3].

A draft is saved work: reports, format, heading, channel and recipient.
Nothing sends a draft; sending is not connected. EDIS takes TAC only, so a
draft for EDIS with IWXXM is refused.
"""

from __future__ import annotations

from collections import Counter
from typing import Final, cast
from uuid import UUID, uuid4

from sqlalchemy import Engine, RowMapping, delete, func, insert, select, update

from .dissemination_prep_db import as_uuid, drafts, iso, lock_user, utc_now
from .dissemination_prep_store import LimitReachedError

MAX_DRAFTS: Final[int] = 100
EDIS_TAC_ONLY: Final[str] = "EDIS takes TAC only. Send IWXXM over AMHS."
_PRODUCT_ORDER: Final[tuple[str, ...]] = ("METAR", "SPECI", "TAF")
_FORMAT_LABEL: Final[dict[str, str]] = {"tac": "TAC", "iwxxm": "IWXXM", "both": "TAC and IWXXM"}
_CHANNEL_LABEL: Final[dict[str, str]] = {"wis2": "WIS2", "edis": "EDIS"}


def edis_format_error(payload: dict[str, object]) -> str | None:
    """Return the EDIS rule error for a draft payload, or ``None``.

    Parameters
    ----------
    payload : dict[str, object]
        Checked draft payload.

    Returns
    -------
    str | None
        ``EDIS_TAC_ONLY`` when the channel is EDIS and the format holds IWXXM.
    """
    if payload.get("channel") == "edis" and payload.get("format") in ("iwxxm", "both"):
        return EDIS_TAC_ONLY
    return None


def draft_summary(payload: dict[str, object]) -> str:
    """Return a short summary such as ``1 METAR, 1 TAF · TAC · EDIS``.

    Parameters
    ----------
    payload : dict[str, object]
        Stored draft payload.

    Returns
    -------
    str
        One-line summary.
    """
    reports = cast("list[dict[str, object]]", payload["reports"])
    counts = Counter(str(item["product"]) for item in reports)
    parts = [f"{counts[name]} {name}" for name in _PRODUCT_ORDER if counts[name]]
    head = ", ".join(parts) if parts else "No reports"
    fmt = _FORMAT_LABEL[str(payload["format"])]
    channel = _CHANNEL_LABEL[str(payload["channel"])]
    return f"{head} · {fmt} · {channel}"


def _heading_line(payload: dict[str, object]) -> str | None:
    """Return the saved TAC heading when every required part is set.

    Parameters
    ----------
    payload : dict[str, object]
        Stored draft payload.

    Returns
    -------
    str | None
        ``T1T2A1A2ii CCCC YYGGgg [BBB]`` or ``None``.
    """
    heading = cast("dict[str, str | None]", payload["heading"])
    parts = [heading[name] for name in ("t1t2", "a1a2", "ii", "cccc", "yygggg")]
    if not all(parts):
        return None
    line = f"{parts[0]}{parts[1]}{parts[2]} {parts[3]} {parts[4]}"
    bbb = heading["bbb"]
    return f"{line} {bbb}" if bbb else line


def _list_item(row: RowMapping) -> dict[str, object]:
    """Map a draft row to its list shape.

    Parameters
    ----------
    row : RowMapping
        Database row.

    Returns
    -------
    dict[str, object]
        Short draft.
    """
    data = row
    payload = dict(data["payload"])
    reports = cast("list[object]", payload["reports"])
    return {
        "id": str(as_uuid(data["id"])),
        "title": data["title"],
        "channel": payload.get("channel"),
        "format": payload.get("format"),
        "report_count": len(reports),
        "heading_tac": _heading_line(payload),
        "summary": draft_summary(payload),
        "created_at": iso(data["created_at"]),
        "updated_at": iso(data["updated_at"]),
    }


def _full(row: RowMapping) -> dict[str, object]:
    """Map a draft row to its full shape.

    Parameters
    ----------
    row : RowMapping
        Database row.

    Returns
    -------
    dict[str, object]
        Draft with payload fields at the top level.
    """
    data = row
    return {**_list_item(row), **dict(data["payload"]), "title": data["title"]}


def list_drafts(engine: Engine, user_id: str) -> list[dict[str, object]]:
    """List the caller's drafts, newest change first.

    Parameters
    ----------
    engine : Engine
        Database.
    user_id : str
        Owner.

    Returns
    -------
    list[dict[str, object]]
        Short drafts.
    """
    stmt = (
        select(drafts)
        .where(drafts.c.user_id == user_id)
        .order_by(drafts.c.updated_at.desc(), drafts.c.created_at.desc())
    )
    with engine.connect() as conn:
        return [_list_item(row) for row in conn.execute(stmt).mappings()]


def get_draft(engine: Engine, user_id: str, draft_id: UUID) -> dict[str, object] | None:
    """Return one of the caller's drafts, or ``None``.

    Parameters
    ----------
    engine : Engine
        Database.
    user_id : str
        Owner.
    draft_id : UUID
        Draft id.

    Returns
    -------
    dict[str, object] | None
        Full draft.
    """
    stmt = select(drafts).where(drafts.c.user_id == user_id, drafts.c.id == draft_id)
    with engine.connect() as conn:
        row = conn.execute(stmt).mappings().first()
    return None if row is None else _full(row)


def create_draft(engine: Engine, user_id: str, payload: dict[str, object]) -> dict[str, object]:
    """Store a new draft.

    Parameters
    ----------
    engine : Engine
        Database.
    user_id : str
        Owner.
    payload : dict[str, object]
        Checked JSON-safe draft (``title`` is kept in its own column).

    Returns
    -------
    dict[str, object]
        Full draft.

    Raises
    ------
    LimitReachedError
        When the caller already has ``MAX_DRAFTS`` drafts.
    """
    new_id = uuid4()
    now = utc_now()
    body = {key: value for key, value in payload.items() if key != "title"}
    with engine.begin() as conn:
        lock_user(conn, user_id)
        count_stmt = select(func.count()).select_from(drafts).where(drafts.c.user_id == user_id)
        if int(conn.execute(count_stmt).scalar_one()) >= MAX_DRAFTS:
            raise LimitReachedError
        conn.execute(
            insert(drafts).values(
                id=new_id,
                user_id=user_id,
                title=payload.get("title", ""),
                payload=body,
                created_at=now,
                updated_at=now,
            )
        )
    stored = get_draft(engine, user_id, new_id)
    assert stored is not None  # written in the transaction above
    return stored


def update_draft(engine: Engine, user_id: str, draft_id: UUID, payload: dict[str, object]) -> dict[str, object] | None:
    """Replace a draft with a checked merged payload.

    Parameters
    ----------
    engine : Engine
        Database.
    user_id : str
        Owner.
    draft_id : UUID
        Draft id.
    payload : dict[str, object]
        Checked JSON-safe draft.

    Returns
    -------
    dict[str, object] | None
        Full draft, or ``None`` when the caller does not own it.
    """
    body = {key: value for key, value in payload.items() if key != "title"}
    stmt = (
        update(drafts)
        .where(drafts.c.user_id == user_id, drafts.c.id == draft_id)
        .values(title=payload.get("title", ""), payload=body, updated_at=utc_now())
    )
    with engine.begin() as conn:
        changed = conn.execute(stmt).rowcount > 0
    return get_draft(engine, user_id, draft_id) if changed else None


def delete_draft(engine: Engine, user_id: str, draft_id: UUID) -> bool:
    """Delete one of the caller's drafts.

    Parameters
    ----------
    engine : Engine
        Database.
    user_id : str
        Owner.
    draft_id : UUID
        Draft id.

    Returns
    -------
    bool
        ``True`` when a row was deleted.
    """
    stmt = delete(drafts).where(drafts.c.user_id == user_id, drafts.c.id == draft_id)
    with engine.begin() as conn:
        return conn.execute(stmt).rowcount > 0


__all__ = [
    "EDIS_TAC_ONLY",
    "MAX_DRAFTS",
    "create_draft",
    "delete_draft",
    "draft_summary",
    "edis_format_error",
    "get_draft",
    "list_drafts",
    "update_draft",
]
