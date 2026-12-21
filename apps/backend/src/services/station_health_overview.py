"""Station health overview: period, stations, verdicts and needs-action list (FR-090..FR-093).

Periods: ``6h``, ``1d``, ``30d`` and ``90d`` end now. A custom period runs
from 00:00 UTC on ``from`` to the end of ``to`` (capped at now). The stores
keep 90 days of reports, so a custom period must start within the last 90
days; an older start is refused (``PeriodError``) rather than shown with
missing data. [Corpus: fr FR-090..FR-097] [Corpus: api]
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, time, timedelta
from typing import Any, Final

from src.services.station_health_metrics import window_timedelta
from src.services.station_health_overview_rows import (
    STATUS_FILTERS,
    ScopeFilter,
    StationRow,
    below_target,
    build_station_row,
    in_scope,
    rank_key,
    summarize,
)
from src.services.station_health_types import StationRecord
from src.services.station_health_verdict_config import VerdictConfig, load_verdict_config
from src.services.station_health_window_rows import load_period_rows, retention_start
from src.services.station_incident_store import open_counts_by_icao

logger = logging.getLogger(__name__)

WINDOWS: Final[tuple[str, ...]] = ("6h", "1d", "30d", "90d")
MAX_CUSTOM_DAYS: Final[int] = 366


class PeriodError(ValueError):
    """
    A period the store cannot aggregate, or a bad date range.

    Attributes
    ----------
    args : tuple[object, ...]
        Exception arguments; the first is the message.
    """


@dataclass(frozen=True, slots=True)
class Period:
    """
    Resolved overview period.

    Attributes
    ----------
    label : str
        Window id, or ``custom``.
    start : datetime
        Inclusive start (UTC).
    end : datetime
        Exclusive end (UTC).
    """

    label: str
    start: datetime
    end: datetime


@dataclass(frozen=True, slots=True)
class OverviewQuery:
    """
    Overview request parameters (already validated by the router).

    Attributes
    ----------
    period : Period
        Resolved period.
    scope : ScopeFilter
        Station filters.
    product : str | None
        ``metar`` or ``taf``, or ``None`` for both.
    status : str
        Status filter key.
    limit : int
        Maximum stations listed.
    """

    period: Period
    scope: ScopeFilter = field(default_factory=ScopeFilter)
    product: str | None = None
    status: str = "all"
    limit: int = 5000


def _parse_day(raw: str, name: str) -> date:
    """
    Parse a ``YYYY-MM-DD`` date.

    Parameters
    ----------
    raw : str
        Date text.
    name : str
        Parameter name for the error message.

    Returns
    -------
    date
        Parsed date.

    Raises
    ------
    PeriodError
        When the date does not exist.
    """
    try:
        return date.fromisoformat(raw)
    except ValueError as exc:
        raise PeriodError(f"'{name}' must be a real date in the form YYYY-MM-DD") from exc


def resolve_period(window: str, date_from: str | None, date_to: str | None, *, now: datetime) -> Period:
    """
    Resolve the overview period.

    Parameters
    ----------
    window : str
        ``6h``, ``1d``, ``30d`` or ``90d`` (ignored for a custom range).
    date_from : str | None
        Custom start day, ``YYYY-MM-DD``.
    date_to : str | None
        Custom end day (inclusive), ``YYYY-MM-DD``.
    now : datetime
        Current UTC time.

    Returns
    -------
    Period
        Resolved period. A custom period runs from 00:00 UTC of ``from`` to
        24:00 UTC of ``to`` (``now`` when ``to`` is today).

    Raises
    ------
    PeriodError
        When only one date is given, the range is reversed, too long, in the
        future, or starts before the 90 days the store keeps.
    """
    if date_from is None and date_to is None:
        return Period(label=window, start=now - window_timedelta(window), end=now)
    if date_from is None or date_to is None:
        raise PeriodError("Give both 'from' and 'to' for a custom period")
    first, last = _parse_day(date_from, "from"), _parse_day(date_to, "to")
    if first > last:
        raise PeriodError("'from' must be on or before 'to'")
    if (last - first).days + 1 > MAX_CUSTOM_DAYS:
        raise PeriodError(f"A custom period can be at most {MAX_CUSTOM_DAYS} days")
    oldest = retention_start(now)
    if first < oldest.date():
        raise PeriodError(
            "The store keeps 90 days of reports. Choose a 'from' date on or after " + oldest.date().isoformat()
        )
    if first > now.date():
        raise PeriodError("'from' cannot be in the future")
    start = datetime.combine(first, time(0), tzinfo=UTC)
    # 24:00 of ``to``; a day that has not ended yet stops at ``now`` (no future hours).
    end = min(datetime.combine(last + timedelta(days=1), time(0), tzinfo=UTC), now)
    return Period(label="custom", start=start, end=end)


def _open_incident_count(icaos: set[str]) -> int:
    """
    Count open incidents for the stations in scope.

    Parameters
    ----------
    icaos : set[str]
        ICAO codes in scope.

    Returns
    -------
    int
        Open incidents; 0 when the incident table cannot be read.
    """
    try:
        counts = open_counts_by_icao()
    except Exception:
        logger.exception("open incident count failed")
        return 0
    return sum(count for icao, count in counts.items() if icao in icaos)


def station_rows(query: OverviewQuery, config: VerdictConfig) -> tuple[list[StationRow], list[str]]:
    """
    Build every station row of the period and the country list.

    Parameters
    ----------
    query : OverviewQuery
        Request parameters.
    config : VerdictConfig
        Verdict settings.

    Returns
    -------
    tuple[list[StationRow], list[str]]
        Rows of stations with reports in the period (before any filter), and
        the sorted distinct countries of those stations.
    """
    stations, records = load_period_rows(query.period.start, query.period.end)
    by_icao: dict[str, list[StationRecord]] = {}
    for row in records:
        if query.product is None or row.product == query.product:
            by_icao.setdefault(row.icao, []).append(row)
    rows = [
        build_station_row(
            icao=icao,
            meta=stations[icao],
            rows=by_icao[icao],
            start=query.period.start,
            end=query.period.end,
            config=config,
        )
        for icao in sorted(by_icao)
        if icao in stations
    ]
    countries = sorted({str(row["country"]) for row in rows if row["country"]})
    return rows, countries


def _iso(value: datetime) -> str:
    """
    Format a UTC instant as ISO 8601 with ``Z``.

    Parameters
    ----------
    value : datetime
        Aware UTC time.

    Returns
    -------
    str
        ISO text.
    """
    return value.astimezone(UTC).isoformat().replace("+00:00", "Z")


def build_overview(query: OverviewQuery, *, now: datetime) -> dict[str, Any]:
    """
    Build the overview payload.

    Parameters
    ----------
    query : OverviewQuery
        Request parameters.
    now : datetime
        Compute time (UTC).

    Returns
    -------
    dict[str, Any]
        Payload matching ``StationHealthOverviewResponse``.
    """
    config = load_verdict_config()
    rows, countries = station_rows(query, config)
    scope_rows = [row for row in rows if in_scope(row, query.scope)]
    listed = sorted(filter(STATUS_FILTERS[query.status], scope_rows), key=rank_key)[: query.limit]
    return {
        "window": query.period.label,
        "range": {"start": _iso(query.period.start), "end": _iso(query.period.end)},
        "computed_at": _iso(now),
        "target_pct": config.target_pct,
        "target_note": config.target_note,
        "cmo_criteria": {"label": config.cmo_label, "configured": config.cmo_configured, "note": config.cmo_note},
        "schematron_in_monitoring": config.schematron_in_monitoring,
        "stations": listed,
        "summary": summarize(scope_rows),
        "needs_action": {
            "below_target": below_target(scope_rows, config.target_pct),
            "stations_without_schedule": sum(1 for row in scope_rows if not row["has_schedule"]),
            "open_incidents": _open_incident_count({str(row["icao"]) for row in scope_rows}),
            "schematron_not_run": not config.schematron_in_monitoring,
        },
        "countries": countries,
    }


__all__ = [
    "MAX_CUSTOM_DAYS",
    "WINDOWS",
    "OverviewQuery",
    "Period",
    "PeriodError",
    "build_overview",
    "resolve_period",
    "station_rows",
]
