"""Station health audit report content (FR-097).

Builds a header block and sections (metrics by station, below-target list,
incidents, metric definitions) from the overview data. The stores keep only
90 days of reports, so the longest period is 90 days. CMO criteria are never invented: while they are not set the
report says "CMO criteria: not set up". [Corpus: fr FR-090..FR-097] [Corpus: api]
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Final, cast

from src.services.station_health_overview import OverviewQuery, build_overview, resolve_period
from src.services.station_health_overview_rows import StationRow, below_target
from src.services.station_health_profile import load_station_health_profile
from src.services.station_health_verdict import METRIC_IDS, METRIC_LABELS
from src.services.station_incident_store import list_incidents

logger = logging.getLogger(__name__)

AUDIT_WINDOWS: Final[dict[str, str]] = {"30d": "30d", "90d": "90d"}
WINDOW_NAMES: Final[dict[str, str]] = {"30d": "Last 30 days", "90d": "Last quarter"}
MEASURES: Final[tuple[str, ...]] = ("icao_opmet", "wdqms", "cmo")
INCLUDES: Final[tuple[str, ...]] = ("metrics", "below_target", "incidents", "definitions")
MAX_STATIONS: Final[int] = 5000
QMS_LINE: Final[str] = "Supports QMS evidence for Annex 3 quality management."

DEFINITIONS: Final[tuple[tuple[str, str], ...]] = (
    ("Availability (%)", "Reports received / reports expected in the period. Needs an expected schedule per station."),
    (
        "METAR timeliness (%)",
        "Received from 5 min before to 10 min after observation time. Excludes SPECI, NIL and AMD; includes COR.",
    ),
    ("TAF timeliness (%)", "Received in the 60 min before validity start. Excludes NIL and AMD; includes COR."),
    ("TAC syntax valid (%)", "Reports that pass the TAC checks in Rule catalogs."),
    ("IWXXM XSD and Schematron pass (%)", "Converted reports that pass the IWXXM schema, then the Schematron rules."),
    ("Annex 3 conformance (%)", "Reports with no Annex 3 rule errors."),
    (
        "Meets WMO standards",
        "Availability, timeliness, TAC syntax valid, IWXXM XSD pass and IWXXM Schematron pass are all at or "
        "above the target. A metric that cannot be measured does not count against the station.",
    ),
    ("Converter", "Reports received, share converted, errors (not converted) and warnings."),
    (
        "Sources",
        "ICAO Asia/Pacific ROBEX OPMET performance indices; WMO WIGOS Data Quality Monitoring System (WDQMS); "
        "ICAO Annex 3 / PANS-MET",
    ),
)


@dataclass
class AuditSection:
    """
    One table of the report.

    Attributes
    ----------
    title : str
        Section title.
    columns : list[str]
        Column names.
    rows : list[list[str]]
        Cell text.
    """

    title: str
    columns: list[str]
    rows: list[list[str]] = field(default_factory=list)


@dataclass
class AuditReport:
    """
    Audit report content.

    Attributes
    ----------
    header : list[tuple[str, str]]
        Key and value lines of the header block.
    sections : list[AuditSection]
        Tables in order.
    """

    header: list[tuple[str, str]]
    sections: list[AuditSection]


def _pct(value: object) -> str:
    """
    Format a percent value, blank when not measured.

    Parameters
    ----------
    value : object
        Number or ``None``.

    Returns
    -------
    str
        Text.
    """
    return "" if value is None else f"{float(cast(float, value)):g}"


def _yes(value: object) -> str:
    """
    Format a flag as ``yes`` or ``no``.

    Parameters
    ----------
    value : object
        Flag.

    Returns
    -------
    str
        ``yes`` or ``no``.
    """
    return "yes" if value else "no"


def wdqms_category(pct: float | None) -> str:
    """
    Name the WDQMS availability category from the profile thresholds.

    Parameters
    ----------
    pct : float | None
        Availability percent.

    Returns
    -------
    str
        Category text.
    """
    profile = load_station_health_profile()
    normal, orange = profile.wdqms_normal_pct, profile.wdqms_orange_pct
    if pct is None:
        return "not measured"
    if pct > 100.0:
        return "over 100%"
    if pct <= 0.0:
        return "none received"
    if pct >= normal:
        return f"{normal:g}% or more"
    if pct >= orange:
        return f"{orange:g}% to under {normal:g}%"
    return f"under {orange:g}%"


def _station_columns(wdqms: bool) -> list[str]:
    """
    Column names of the metrics-by-station table.

    Parameters
    ----------
    wdqms : bool
        Add the WDQMS category columns.

    Returns
    -------
    list[str]
        Column names.
    """
    cols = ["ICAO", "Name", "Country", "ICAO region", "WMO region", "CMO member"]
    cols += [f"{METRIC_LABELS[key]} (%)" for key in METRIC_IDS]
    cols += ["Reporting met", "Data quality met", "WMO standards met", "Lowest metric", "Lowest (%)"]
    cols += ["Reports received", "Converted (%)", "Converter errors", "Warnings", "Most common issue", "Schedule set"]
    if wdqms:
        cols += ["WDQMS METAR availability", "WDQMS TAF availability"]
    return cols


def _station_cells(row: StationRow, wdqms: bool) -> list[str]:
    """
    Cells of one station row.

    Parameters
    ----------
    row : StationRow
        Overview station row.
    wdqms : bool
        Add the WDQMS category cells.

    Returns
    -------
    list[str]
        Cell text.
    """
    lowest = row["lowest"]
    top = row["top_issue"]
    metrics = row["metrics"]
    cells = [row["icao"], row["name"] or "", row["country"] or "", row["icao_region"], row["wmo_region"]]
    cells.append(_yes(row["cmo_member"]))
    cells += [_pct(metrics[key]) for key in METRIC_IDS]
    cells += [_yes(row["reporting_met"]), _yes(row["quality_met"]), _yes(row["wmo_met"])]
    cells += [METRIC_LABELS[lowest["metric_id"]] if lowest else "", _pct(lowest["pct"]) if lowest else ""]
    cells += [str(row["received"]), _pct(row["converted_pct"]), str(row["errors"]), str(row["warnings"])]
    cells += [(top["label"] or top["code"]) if top else "", _yes(row["has_schedule"])]
    if wdqms:
        cells += [wdqms_category(metrics["metar_availability"]), wdqms_category(metrics["taf_availability"])]
    return [str(cell) for cell in cells]


def _measure_lines(payload: dict[str, Any], measures: tuple[str, ...]) -> list[tuple[str, str]]:
    """
    Header lines for the chosen measures.

    Parameters
    ----------
    payload : dict[str, Any]
        Overview payload.
    measures : tuple[str, ...]
        Chosen measures.

    Returns
    -------
    list[tuple[str, str]]
        Header lines.
    """
    summary = payload["summary"]
    lines: list[tuple[str, str]] = []
    if "icao_opmet" in measures:
        text = f"availability and timeliness at {payload['target_pct']:g}%: {summary['reporting_met_count']} of "
        lines.append(("ICAO OPMET monitoring", text + f"{summary['station_count']} stations met"))
    if "wdqms" in measures:
        lines.append(("WMO WDQMS availability categories", "per station, in the station table"))
    if "cmo" in measures:
        cmo = payload["cmo_criteria"]
        value = cmo["note"] if cmo["configured"] else "not set up"
        lines.append((str(cmo["label"]), value))
    return lines


def _incident_section(icaos: set[str]) -> AuditSection:
    """
    Incidents and corrective actions for the stations in the report.

    Parameters
    ----------
    icaos : set[str]
        ICAO codes in the report.

    Returns
    -------
    AuditSection
        Incident table (empty when the log cannot be read).
    """
    section = AuditSection(
        "Incidents and corrective actions",
        ["ICAO", "Metric", "Title", "Status", "Opened (UTC)", "Closed (UTC)", "Detail", "Corrective action"],
    )
    try:
        incidents = list_incidents(status="all")
    except Exception:
        logger.exception("audit report incident read failed")
        return section
    for item in incidents:
        if item.icao not in icaos:
            continue
        closed = item.closed_at.isoformat() if item.closed_at else ""
        section.rows.append(
            [
                item.icao,
                METRIC_LABELS.get(item.metric_id, item.metric_id),
                item.title,
                item.status,
                item.opened_at.isoformat(),
                closed,
                item.detail,
                item.corrective_action,
            ]
        )
    return section


def build_audit_report(
    window: str, measures: tuple[str, ...], include: tuple[str, ...], *, now: datetime
) -> AuditReport:
    """
    Build the audit report content.

    Parameters
    ----------
    window : str
        ``30d`` or ``90d``.
    measures : tuple[str, ...]
        Chosen measures.
    include : tuple[str, ...]
        Chosen sections.
    now : datetime
        Generation time (UTC).

    Returns
    -------
    AuditReport
        Header and sections.
    """
    period = resolve_period(AUDIT_WINDOWS[window], None, None, now=now)
    payload = build_overview(OverviewQuery(period=period, limit=MAX_STATIONS), now=now)
    rows: list[StationRow] = payload["stations"]
    summary = payload["summary"]
    header = [
        ("Report", "Station health audit report"),
        ("Period", f"{WINDOW_NAMES[window]}: {payload['range']['start']} to {payload['range']['end']}"),
        ("Generated", payload["computed_at"]),
        ("Target", f"{payload['target_pct']:g}% ({payload['target_note']})"),
        ("Stations", f"{summary['station_count']} with reports; {summary['met_count']} met WMO standards"),
    ]
    if not payload["schematron_in_monitoring"]:
        header.append(("IWXXM Schematron", "not run in monitoring; the column is blank"))
    header += _measure_lines(payload, measures)
    header.append(("Note", QMS_LINE))
    sections: list[AuditSection] = []
    if "metrics" in include:
        wdqms = "wdqms" in measures
        table = AuditSection("Metrics by station", _station_columns(wdqms))
        table.rows = [_station_cells(row, wdqms) for row in rows]
        sections.append(table)
    if "below_target" in include:
        items = below_target(rows, float(payload["target_pct"]), limit=MAX_STATIONS * len(METRIC_IDS))
        table = AuditSection("Below target", ["ICAO", "Metric", "Value (%)"])
        table.rows = [[item["icao"], METRIC_LABELS[item["metric_id"]], _pct(item["pct"])] for item in items]
        sections.append(table)
    if "incidents" in include:
        sections.append(_incident_section({str(row["icao"]) for row in rows}))
    if "definitions" in include:
        sections.append(
            AuditSection("Metric definitions and data sources", ["Term", "Definition"], [list(d) for d in DEFINITIONS])
        )
    return AuditReport(header=header, sections=sections)


__all__ = [
    "AUDIT_WINDOWS",
    "INCLUDES",
    "MAX_STATIONS",
    "MEASURES",
    "QMS_LINE",
    "AuditReport",
    "AuditSection",
    "build_audit_report",
    "wdqms_category",
]
