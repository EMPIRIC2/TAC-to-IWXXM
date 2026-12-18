"""Live feed rows from the latest live-map evaluation snapshot (FR-090, D-027).

One read over the 15-minute snapshot that ``live_map_eval`` writes. No new
ingest: the page says how fresh the snapshot is (``computed_at``, ``stale``).
Lateness uses the Station health timeliness rules and profile thresholds
(see ``live_feed_timing``), so both pages agree.
[Corpus: fr FR-090..FR-097] [Corpus: api] [Corpus: tech-spec TR-13..TR-16]
"""

from __future__ import annotations

import hashlib
import logging
import re
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, cast

from src.services.icao_country import country_for_icao
from src.services.live_feed_timing import iso_z, lateness, parse_time
from src.services.live_map_cache_part_1 import RETENTION_HOURS
from src.services.live_map_eval import SNAPSHOT_REPORT_CAP, eval_interval_seconds
from src.services.live_map_eval_store import get_live_map_eval_store

logger = logging.getLogger(__name__)

_LAST_HOUR_SECONDS = 60 * 60
_ICAO_RE = re.compile(r"^[A-Z][A-Z0-9]{3}$")

NameLookup = Callable[[str], "str | None"]


@dataclass(frozen=True)
class FeedQuery:
    """Validated filters for one feed request.

    Attributes
    ----------
    q : str
        Lower-case search text; empty for no search.
    product : str | None
        Lower-case product id.
    result : str | None
        ``err``, ``warn``, ``late`` or ``ok``.
    station : str | None
        Upper-case ICAO code.
    limit : int
        Page size.
    offset : int
        Rows to skip.
    """

    q: str = ""
    product: str | None = None
    result: str | None = None
    station: str | None = None
    limit: int = 50
    offset: int = 0


def _utc_now() -> datetime:
    """Clock for snapshot age (tests may replace this).

    Returns
    -------
    datetime
        Current UTC time.
    """
    return datetime.now(UTC)


def row_id(station: str, product: str, observed_at: str, tac: str) -> str:
    """Stable id for one feed row.

    Parameters
    ----------
    station : str
        Station or place id.
    product : str
        Product id.
    observed_at : str
        Observation time text.
    tac : str
        Report text.

    Returns
    -------
    str
        First 16 hex digits of a SHA-256 hash.
    """
    raw = "\x1f".join((station, product, observed_at, tac)).encode()
    return hashlib.sha256(raw).hexdigest()[:16]


def place_label(station: str, names: NameLookup) -> str | None:
    """Return ``"Name, Country"`` for an ICAO station when known.

    Parameters
    ----------
    station : str
        Station or place id.
    names : NameLookup
        Station name lookup.

    Returns
    -------
    str | None
        Name and country, one of them, or None.
    """
    if not _ICAO_RE.match(station):
        return None
    parts = [part for part in (names(station), country_for_icao(station)) if part]
    return ", ".join(parts) or None


def _item(raw: Mapping[str, Any], names: NameLookup) -> dict[str, Any]:
    """Build one response item from a snapshot ``reports`` row.

    Parameters
    ----------
    raw : Mapping[str, Any]
        Row written by ``live_map_eval._feed_row``.
    names : NameLookup
        Station name lookup.

    Returns
    -------
    dict[str, Any]
        Item in the ``LiveFeedItem`` shape.
    """
    station = str(raw.get("station") or "").upper()
    product = str(raw.get("product") or "").lower()
    tac = str(raw.get("tac") or "")
    observed_text = str(raw.get("observed_at") or "")
    received = parse_time(raw.get("received_at"))
    observed = parse_time(observed_text)
    late, delay, basis = lateness(product, tac, observed, received)
    result = str(raw.get("result") or "ok")
    issues_raw = raw.get("issues")
    issues = cast(list[object], issues_raw) if isinstance(issues_raw, list) else []
    return {
        "id": row_id(station, product, observed_text, tac),
        "time": iso_z(received) if received else (iso_z(observed) if observed else observed_text),
        "observed_at": iso_z(observed) if observed else observed_text,
        "received_at": iso_z(received) if received else None,
        "station": station,
        "place": place_label(station, names),
        "product": product.upper(),
        "tac": tac,
        "result": result if result in {"ok", "warn", "err"} else "ok",
        "warning_count": int(raw.get("warning_count") or 0),
        "late": late,
        "delay_minutes": delay,
        "delay_basis": basis,
        "issues": [str(item) for item in issues][:5],
    }


_names: dict[str, str | None] = {}
_names_stamp: list[str | None] = [None]


def clear_name_cache() -> None:
    """Forget remembered station names (tests and new snapshots)."""
    _names.clear()
    _names_stamp[0] = None


def prime_station_names(rows: object) -> None:
    """Load the names of every station in a snapshot with one query.

    Only the Postgres store can answer in bulk; the memory store is fast per
    station. A failure leaves the per-station lookup to do the work.

    Parameters
    ----------
    rows : object
        The snapshot ``reports`` list.
    """
    if not isinstance(rows, list):
        return
    codes = sorted(
        {
            str(cast(Mapping[str, Any], row).get("station") or "").upper()
            for row in cast(list[object], rows)
            if isinstance(row, Mapping)
        }
        - {""}
    )
    from src.services.station_health_store import get_station_health_store

    engine = getattr(get_station_health_store(), "_engine", None)
    if engine is None or not codes:
        return
    from sqlalchemy import bindparam, text

    try:
        with engine.connect() as conn:
            found = conn.execute(
                text("SELECT icao, name FROM station_registry WHERE icao IN :codes").bindparams(
                    bindparam("codes", expanding=True)
                ),
                {"codes": codes},
            ).all()
    except Exception:
        logger.warning("live_feed: bulk station name lookup failed", exc_info=True)
        return
    names = {str(row[0]).upper(): (str(row[1]) if row[1] else None) for row in found}
    for code in codes:
        _names[code] = names.get(code)


def station_name(icao: str) -> str | None:
    """Return the Station health registry name for one ICAO code.

    Answers, including misses, are remembered until the snapshot changes.
    A store error gives None and is not remembered.

    Parameters
    ----------
    icao : str
        Upper-case ICAO code.

    Returns
    -------
    str | None
        Station name, or None when unknown.
    """
    if icao in _names:
        return _names[icao]
    from src.services.station_health_store import get_station_health_store

    try:
        rows = get_station_health_store().search_stations(icao.lower(), 1)
    except Exception:
        logger.warning("live_feed: station name lookup failed for %s", icao, exc_info=True)
        return None
    found = next((row for row in rows if str(row.get("icao") or "").upper() == icao), None)
    name = found.get("name") if found else None
    _names[icao] = str(name) if name else None
    return _names[icao]


def _matches(item: Mapping[str, Any], query: FeedQuery) -> bool:
    """Apply the ``q``, ``product`` and ``station`` filters to one item.

    Parameters
    ----------
    item : Mapping[str, Any]
        Response item.
    query : FeedQuery
        Filters.

    Returns
    -------
    bool
        True when the item passes every filter.
    """
    if query.station and item["station"] != query.station:
        return False
    if query.product and item["product"] != query.product.upper():
        return False
    haystack = " ".join((item["station"], item["place"] or "", item["product"])).lower()
    return query.q in haystack


def _result_matches(item: Mapping[str, Any], result: str | None) -> bool:
    """Apply the ``result`` filter (``late`` reads the late flag).

    Parameters
    ----------
    item : Mapping[str, Any]
        Response item.
    result : str | None
        ``err``, ``warn``, ``late``, ``ok`` or None.

    Returns
    -------
    bool
        True when the item passes.
    """
    if result is None:
        return True
    if result == "late":
        return item["late"] is True
    return bool(item["result"] == result)


def _counts(items: Sequence[Mapping[str, Any]]) -> dict[str, int]:
    """Count rows by tab.

    Parameters
    ----------
    items : Sequence[Mapping[str, Any]]
        Rows after ``q``, ``product`` and ``station``.

    Returns
    -------
    dict[str, int]
        ``all``, ``err``, ``warn`` and ``late``.
    """
    return {
        "all": len(items),
        "err": sum(1 for item in items if item["result"] == "err"),
        "warn": sum(1 for item in items if item["result"] == "warn"),
        "late": sum(1 for item in items if item["late"] is True),
    }


def _last_hour(items: Sequence[Mapping[str, Any]], computed: datetime | None) -> dict[str, int | bool]:
    """Totals for snapshot rows whose time is within 60 minutes of the snapshot.

    Parameters
    ----------
    items : Sequence[Mapping[str, Any]]
        Every snapshot row.
    computed : datetime | None
        Snapshot time.

    Returns
    -------
    dict[str, int | bool]
        ``reports``, ``stations``, ``errors``, ``warnings``, ``late`` and
        ``capped`` (the snapshot holds ``SNAPSHOT_REPORT_CAP`` rows).
    """
    recent: list[Mapping[str, Any]] = []
    if computed is not None:
        for item in items:
            stamp = parse_time(item["time"])
            if stamp is not None and (computed - stamp).total_seconds() <= _LAST_HOUR_SECONDS:
                recent.append(item)
    tabs = _counts(recent)
    return {
        "reports": tabs["all"],
        "stations": len({item["station"] for item in recent}),
        "errors": tabs["err"],
        "warnings": tabs["warn"],
        "late": tabs["late"],
        "capped": len(items) >= SNAPSHOT_REPORT_CAP,
    }


def build_feed(
    snapshot: Mapping[str, Any],
    query: FeedQuery,
    *,
    now: datetime,
    interval_seconds: int,
    names: NameLookup,
) -> dict[str, Any]:
    """Build the ``GET /api/v1/live-feed`` body from one snapshot.

    A snapshot without a ``reports`` list (the zeroed default before the
    first compute, or one written before this field existed) counts as no
    snapshot.

    Parameters
    ----------
    snapshot : Mapping[str, Any]
        Latest evaluation snapshot.
    query : FeedQuery
        Filters and page.
    now : datetime
        Clock for the snapshot age.
    interval_seconds : int
        Seconds between snapshots.
    names : NameLookup
        Station name lookup.

    Returns
    -------
    dict[str, Any]
        Body in the ``LiveFeedResponse`` shape.
    """
    raw_rows = snapshot.get("reports")
    computed = parse_time(snapshot.get("computed_at")) if isinstance(raw_rows, list) else None
    rows = cast(list[object], raw_rows) if computed is not None else []
    items = [_item(cast(Mapping[str, Any], row), names) for row in rows if isinstance(row, Mapping)]
    age = max(0, int((now - computed).total_seconds())) if computed is not None else None
    matching = [item for item in items if _matches(item, query)]
    filtered = [item for item in matching if _result_matches(item, query.result)]
    return {
        "computed_at": iso_z(computed) if computed is not None else None,
        "age_seconds": age,
        "interval_seconds": interval_seconds,
        "stale": age is None or age > 2 * interval_seconds,
        "retention_hours": RETENTION_HOURS,
        "last_hour": _last_hour(items, computed),
        "counts": _counts(matching),
        "total": len(filtered),
        "items": filtered[query.offset : query.offset + query.limit],
    }


def read_live_feed(query: FeedQuery) -> dict[str, Any]:
    """Read the latest snapshot and build one feed page.

    Station names are remembered per snapshot time.

    Parameters
    ----------
    query : FeedQuery
        Filters and page.

    Returns
    -------
    dict[str, Any]
        Body in the ``LiveFeedResponse`` shape.
    """
    snapshot = get_live_map_eval_store().read_latest()
    stamp = snapshot.get("computed_at")
    key = stamp if isinstance(stamp, str) else None
    if key != _names_stamp[0]:
        clear_name_cache()
        _names_stamp[0] = key
        prime_station_names(snapshot.get("reports"))
    return build_feed(
        snapshot,
        query,
        now=_utc_now(),
        interval_seconds=eval_interval_seconds(),
        names=station_name,
    )
