"""Response models for ``GET /api/v1/station-health/overview`` (FR-090..FR-093).

No grade letters. [Corpus: api] [Corpus: fr FR-090..FR-097]
"""

from __future__ import annotations

from pydantic import BaseModel


class OverviewRangeModel(BaseModel):
    """
    Period bounds.

    Attributes
    ----------
    start : str
        Inclusive start, ISO 8601 UTC.
    end : str
        Exclusive end, ISO 8601 UTC.
    """

    start: str
    end: str


class CmoCriteriaModel(BaseModel):
    """
    CMO criteria setting (owner to confirm).

    Attributes
    ----------
    label : str
        Label.
    configured : bool
        True only when the owner set the criteria.
    note : str
        Note while not set.
    """

    label: str
    configured: bool
    note: str


class LowestMetricModel(BaseModel):
    """
    Weakest metric of a station.

    Attributes
    ----------
    metric_id : str
        Metric id.
    pct : float
        Value in percent.
    """

    metric_id: str
    pct: float


class TopIssueModel(BaseModel):
    """
    Most common issue of a station.

    Attributes
    ----------
    code : str
        Issue catalog code.
    label : str | None
        Short label from the issue catalog, or ``None``.
    count : int
        Reports with the code.
    """

    code: str
    label: str | None
    count: int


class StationOverviewModel(BaseModel):
    """
    One station row.

    Attributes
    ----------
    icao : str
        Station ICAO.
    name : str | None
        Station name.
    country : str | None
        Country or territory.
    icao_region : str
        ICAO region group.
    wmo_region : str
        WMO region or ``unknown``.
    cmo_member : bool
        In the configured CMO member list.
    metrics : dict[str, float | None]
        The nine metric values; ``None`` when not measured or not applicable.
    reporting_met : bool
        Availability and timeliness at the target.
    quality_met : bool
        TAC syntax, IWXXM XSD and Schematron at the target.
    wmo_met : bool
        All seven at the target.
    lowest : LowestMetricModel | None
        Lowest of the nine metrics with a value.
    received : int
        Reports received in the period.
    converted_pct : float | None
        Share converted, or ``None`` when no convert result is stored.
    errors : int
        Reports not converted.
    warnings : int
        Converted reports with at least one issue.
    top_issue : TopIssueModel | None
        Most common issue.
    has_schedule : bool
        An expected schedule exists (operator setting or file registry).
    """

    icao: str
    name: str | None
    country: str | None
    icao_region: str
    wmo_region: str
    cmo_member: bool
    metrics: dict[str, float | None]
    reporting_met: bool
    quality_met: bool
    wmo_met: bool
    lowest: LowestMetricModel | None
    received: int
    converted_pct: float | None
    errors: int
    warnings: int
    top_issue: TopIssueModel | None
    has_schedule: bool


class WorstErrorStationModel(BaseModel):
    """
    Station with the most converter errors.

    Attributes
    ----------
    icao : str
        Station ICAO.
    errors : int
        Converter errors.
    """

    icao: str
    errors: int


class OverviewSummaryModel(BaseModel):
    """
    Summary over the stations in scope.

    Attributes
    ----------
    station_count : int
        Stations in scope.
    met_count : int
        Stations that met WMO standards.
    reporting_met_count : int
        Stations that met reporting.
    quality_met_count : int
        Stations that met data quality.
    error_total : int
        Converter errors in scope.
    error_station_count : int
        Stations with at least one converter error.
    worst_error_station : WorstErrorStationModel | None
        Station with the most errors.
    """

    station_count: int
    met_count: int
    reporting_met_count: int
    quality_met_count: int
    error_total: int
    error_station_count: int
    worst_error_station: WorstErrorStationModel | None


class BelowTargetModel(BaseModel):
    """
    One station metric below the target.

    Attributes
    ----------
    icao : str
        Station ICAO.
    metric_id : str
        Metric id.
    pct : float
        Value in percent.
    """

    icao: str
    metric_id: str
    pct: float


class NeedsActionModel(BaseModel):
    """
    Needs-action counts.

    Attributes
    ----------
    below_target : list[BelowTargetModel]
        Every low result, worst first.
    stations_without_schedule : int
        Stations in scope without an expected schedule.
    open_incidents : int
        Open incidents for stations in scope.
    schematron_not_run : bool
        True while monitoring does not run Schematron.
    """

    below_target: list[BelowTargetModel]
    stations_without_schedule: int
    open_incidents: int
    schematron_not_run: bool


class StationHealthOverviewResponse(BaseModel):
    """
    Station health overview payload.

    Attributes
    ----------
    window : str
        Window id or ``custom``.
    range : OverviewRangeModel
        Period bounds.
    computed_at : str
        Compute time, ISO 8601 UTC.
    target_pct : float
        Target percent (owner to confirm).
    target_note : str
        Owner to-do note for the target.
    cmo_criteria : CmoCriteriaModel
        CMO criteria setting.
    schematron_in_monitoring : bool
        Monitoring runs Schematron.
    stations : list[StationOverviewModel]
        Listed stations, not met first.
    summary : OverviewSummaryModel
        Summary over the scope.
    needs_action : NeedsActionModel
        Needs-action counts.
    countries : list[str]
        Countries of stations with reports in the period.
    """

    window: str
    range: OverviewRangeModel
    computed_at: str
    target_pct: float
    target_note: str
    cmo_criteria: CmoCriteriaModel
    schematron_in_monitoring: bool
    stations: list[StationOverviewModel]
    summary: OverviewSummaryModel
    needs_action: NeedsActionModel
    countries: list[str]


__all__ = [
    "BelowTargetModel",
    "CmoCriteriaModel",
    "LowestMetricModel",
    "NeedsActionModel",
    "OverviewRangeModel",
    "OverviewSummaryModel",
    "StationHealthOverviewResponse",
    "StationOverviewModel",
    "TopIssueModel",
    "WorstErrorStationModel",
]
