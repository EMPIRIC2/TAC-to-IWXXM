"""Per-station rows, filters and summary for the Station health overview (FR-090..FR-093).

No grade letters. [Corpus: fr FR-090..FR-097] [Corpus: api] [Corpus: ui-style]
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Final

from src.services.icao_country import country_for_icao, icao_region_for
from src.services.station_health_converter import converter_figures
from src.services.station_health_schedule import get_station_schedule
from src.services.station_health_tier1 import compute_tier1_dimensions
from src.services.station_health_types import StationMeta, StationRecord
from src.services.station_health_verdict import METRIC_IDS, metrics_from_dims, station_verdict
from src.services.station_health_verdict_config import VerdictConfig
from src.services.station_health_wmo_region import wmo_region_for_icao

MAX_BELOW_TARGET: Final[int] = 20

StationRow = dict[str, Any]


@dataclass(frozen=True, slots=True)
class ScopeFilter:
    """
    Station filters that narrow the scope (applied before the status filter).

    Attributes
    ----------
    icao_region : str | None
        ICAO region group, such as ``CAR``.
    wmo_region : str | None
        WMO region ``I`` to ``VI``.
    country : str | None
        Country name, as ``country_for_icao`` gives it.
    group : str | None
        ``cmo`` for CMO members only.
    q : str | None
        Case-insensitive text in ICAO, name or country.
    """

    icao_region: str | None = None
    wmo_region: str | None = None
    country: str | None = None
    group: str | None = None
    q: str | None = None


def build_station_row(
    *,
    icao: str,
    meta: StationMeta,
    rows: list[StationRecord],
    start: datetime,
    end: datetime,
    config: VerdictConfig,
) -> StationRow:
    """
    Build one overview station row.

    Parameters
    ----------
    icao : str
        Station ICAO.
    meta : StationMeta
        Registry metadata.
    rows : list[StationRecord]
        Station reports in the period (product filter already applied).
    start : datetime
        Period start (UTC).
    end : datetime
        Period end (UTC).
    config : VerdictConfig
        Verdict settings.

    Returns
    -------
    StationRow
        Row matching ``StationOverviewModel``.
    """
    schedule = get_station_schedule(icao)
    dims = compute_tier1_dimensions(
        icao=icao, rows=rows, window_key="period", window_start=start, window_end=end, schedule=schedule
    )
    metrics = metrics_from_dims(dims, schematron_in_monitoring=config.schematron_in_monitoring)
    verdict = station_verdict(metrics, config.target_pct)
    figures = converter_figures(rows)
    top = figures.top_issue
    return {
        "icao": icao,
        "name": meta.name,
        "country": country_for_icao(icao),
        "icao_region": icao_region_for(icao),
        "wmo_region": wmo_region_for_icao(icao, country=meta.country),
        "cmo_member": icao in config.cmo_members,
        "metrics": metrics,
        "reporting_met": verdict.reporting_met,
        "quality_met": verdict.quality_met,
        "wmo_met": verdict.wmo_met,
        "lowest": None
        if verdict.lowest is None
        else {"metric_id": verdict.lowest.metric_id, "pct": verdict.lowest.pct},
        "received": figures.received,
        "converted_pct": figures.converted_pct,
        "errors": figures.errors,
        "warnings": figures.warnings,
        "top_issue": None if top is None else {"code": top.code, "label": top.label, "count": top.count},
        "has_schedule": schedule is not None,
    }


def _text_match(row: StationRow, q: str) -> bool:
    """
    Return True when ``q`` is in the ICAO, name or country (any case).

    Parameters
    ----------
    row : StationRow
        Station row.
    q : str
        Lower-case search text.

    Returns
    -------
    bool
        Match flag.
    """
    hay = " ".join(str(row.get(key) or "") for key in ("icao", "name", "country")).lower()
    return q in hay


def in_scope(row: StationRow, scope: ScopeFilter) -> bool:
    """
    Return True when the row passes every scope filter.

    Parameters
    ----------
    row : StationRow
        Station row.
    scope : ScopeFilter
        Filters.

    Returns
    -------
    bool
        Scope flag.
    """
    checks = (
        scope.icao_region is None or row["icao_region"] == scope.icao_region,
        scope.wmo_region is None or row["wmo_region"] == scope.wmo_region,
        scope.country is None or (row["country"] or "").lower() == scope.country.lower(),
        scope.group is None or bool(row["cmo_member"]),
        not scope.q or _text_match(row, scope.q.strip().lower()),
    )
    return all(checks)


STATUS_FILTERS: Final[dict[str, Callable[[StationRow], bool]]] = {
    "all": lambda row: True,
    "ok": lambda row: bool(row["wmo_met"]),
    "bad": lambda row: not row["wmo_met"],
    "rep": lambda row: not row["reporting_met"],
    "qual": lambda row: not row["quality_met"],
    "conv": lambda row: int(row["errors"]) > 0,
}


def rank_key(row: StationRow) -> tuple[bool, float, str]:
    """
    Sort key: not met first, then lowest metric value, then ICAO.

    Parameters
    ----------
    row : StationRow
        Station row.

    Returns
    -------
    tuple[bool, float, str]
        Sort key (a station with no metric value sorts last in its group).
    """
    lowest = row["lowest"]
    value = float(lowest["pct"]) if lowest is not None else float("inf")
    return (bool(row["wmo_met"]), value, str(row["icao"]))


def summarize(scope_rows: list[StationRow]) -> dict[str, Any]:
    """
    Summarise the stations in scope.

    Parameters
    ----------
    scope_rows : list[StationRow]
        Station rows after the scope filters.

    Returns
    -------
    dict[str, Any]
        Summary matching ``OverviewSummaryModel``.
    """
    with_errors = [row for row in scope_rows if int(row["errors"]) > 0]
    worst = min(with_errors, key=lambda row: (-int(row["errors"]), str(row["icao"])), default=None)
    return {
        "station_count": len(scope_rows),
        "met_count": sum(1 for row in scope_rows if row["wmo_met"]),
        "reporting_met_count": sum(1 for row in scope_rows if row["reporting_met"]),
        "quality_met_count": sum(1 for row in scope_rows if row["quality_met"]),
        "error_total": sum(int(row["errors"]) for row in scope_rows),
        "error_station_count": len(with_errors),
        "worst_error_station": None if worst is None else {"icao": worst["icao"], "errors": worst["errors"]},
    }


def below_target(scope_rows: list[StationRow], target: float, *, limit: int = MAX_BELOW_TARGET) -> list[dict[str, Any]]:
    """
    List station metrics below the target, worst first.

    Parameters
    ----------
    scope_rows : list[StationRow]
        Station rows after the scope filters.
    target : float
        Target percent.
    limit : int
        Maximum items.

    Returns
    -------
    list[dict[str, Any]]
        Items ``{icao, metric_id, pct}``.
    """
    items: list[dict[str, Any]] = []
    for row in scope_rows:
        for metric_id in METRIC_IDS:
            pct = row["metrics"][metric_id]
            if pct is not None and pct < target:
                items.append({"icao": row["icao"], "metric_id": metric_id, "pct": pct})
    items.sort(key=lambda item: (item["pct"], item["icao"], METRIC_IDS.index(item["metric_id"])))
    return items[:limit]


__all__ = [
    "MAX_BELOW_TARGET",
    "STATUS_FILTERS",
    "ScopeFilter",
    "StationRow",
    "below_target",
    "build_station_row",
    "in_scope",
    "rank_key",
    "summarize",
]
