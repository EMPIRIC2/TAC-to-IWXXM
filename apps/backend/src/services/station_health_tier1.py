"""Tier 1 station-by-station health dimensions (F39 / SH-00x)."""

from __future__ import annotations

import re
from dataclasses import asdict, dataclass
from datetime import UTC, datetime, timedelta
from typing import Any, Final, Literal

from src.services.station_health_profile import StationHealthProfile, load_station_health_profile
from src.services.station_health_rules import metar_rule_conformance_pass, taf_rule_conformance_pass
from src.services.station_health_schedule import (
    StationSchedule,
    expected_metar_slots,
    expected_taf_cycles,
    get_station_schedule,
)
from src.services.station_health_types import StationRecord

Band = Literal["A", "B", "C", "F", "black", "pink", "grey", "n/a"]

_NIL_RE: Final[re.Pattern[str]] = re.compile(r"\bNIL\b", re.IGNORECASE)
_OBS_TIME_RE: Final[re.Pattern[str]] = re.compile(r"\b\d{2}(?P<hh>\d{2})(?P<mm>\d{2})Z\b")
_TAF_VALID_RE: Final[re.Pattern[str]] = re.compile(
    r"\b(?P<fd>\d{2})(?P<fh>\d{2})/(?P<td>\d{2})(?P<th>\d{2})\b",
)


@dataclass(frozen=True, slots=True)
class Tier1Dimension:
    """
    One Tier 1 metric for a station window.

    Attributes
    ----------
    id : str
        Metric id.
    label : str
        Operator label.
    score_pct : float | None
        0–100+ percent when computable.
    band : Band
        Traffic-light / WDQMS-style band.
    numerator : int
        Pass / received / actual count.
    denominator : int
        Expected or received denominator.
    source : str
        Citation string.
    notes : str
        Operator notes (e.g. T2I-observed, missing schedule).
    schematron_commit : str | None
        Pinned commit when applicable.
    """

    id: str
    label: str
    score_pct: float | None
    band: Band
    numerator: int
    denominator: int
    source: str
    notes: str = ""
    schematron_commit: str | None = None


def availability_band(pct: float, profile: StationHealthProfile) -> Band:
    """
    Map availability percent to WDQMS / ICAO bands (SH-004).

    Parameters
    ----------
    pct : float
        Availability percent (may exceed 100).
    profile : StationHealthProfile
        Threshold profile.

    Returns
    -------
    Band
        Band token.
    """
    if pct > 100.0:
        return "pink"
    if pct <= 0.0:
        return "black"
    if pct >= profile.icao_availability_compliant_pct:
        return "A"
    if pct >= profile.wdqms_normal_pct:
        return "B"
    if pct >= profile.wdqms_orange_pct:
        return "C"
    return "F"


def rate_band(pct: float | None, *, compliant: float) -> Band:
    """
    Map a rate (timeliness / validity) to A/F or n/a.

    Parameters
    ----------
    pct : float | None
        Rate percent, or None when not applicable.
    compliant : float
        Compliant threshold.

    Returns
    -------
    Band
        Band token.
    """
    if pct is None:
        return "n/a"
    if pct >= compliant:
        return "A"
    return "F"


def _is_nil(tac_text: str) -> bool:
    """
    Return True when the TAC body is a NIL report.

    Parameters
    ----------
    tac_text : str
        TAC text.

    Returns
    -------
    bool
        NIL flag.
    """
    return bool(_NIL_RE.search(tac_text or ""))


def _metar_timely(row: StationRecord, *, max_delay_s: int) -> bool:
    """
    Evaluate METAR timeliness from ingested_at − observed_at (SH-010).

    Parameters
    ----------
    row : StationRecord
        Observation.
    max_delay_s : int
        Max timely delay seconds.

    Returns
    -------
    bool
        True timely, False late (including large negative clock skew).
    """
    delay = (row.ingested_at - row.observed_at).total_seconds()
    if delay < -15 * 60:
        return False
    return delay <= max_delay_s


def _taf_validity_start(row: StationRecord) -> datetime | None:
    """
    Parse TAF validity start from TAC text using observed day context.

    Parameters
    ----------
    row : StationRecord
        TAF observation.

    Returns
    -------
    datetime | None
        Validity start UTC, when parseable.
    """
    match = _TAF_VALID_RE.search(row.tac_text or "")
    if not match:
        return None
    day = int(match.group("fd"))
    hour = int(match.group("fh"))
    base = row.observed_at.astimezone(UTC)
    # Clamp day into the observed month when possible; else keep base day.
    use_day = day if 1 <= day <= 28 else min(base.day, 28)
    start = base.replace(day=use_day, hour=hour, minute=0, second=0, microsecond=0)
    if day <= 28:
        try:
            start = base.replace(day=day, hour=hour, minute=0, second=0, microsecond=0)
        except ValueError:  # pragma: no cover - month-length edge
            pass
    if start < base - timedelta(days=20):
        month = base.month + 1 if base.month < 12 else 1
        year = base.year if base.month < 12 else base.year + 1
        try:
            start = start.replace(year=year, month=month, day=min(day, 28))
        except ValueError:  # pragma: no cover - calendar edge
            return None
    return start


def _taf_timely(row: StationRecord, profile: StationHealthProfile) -> bool | None:
    """
    Evaluate TAF timeliness vs validity start (SH-011).

    Timely when received between max and min seconds before validity start
    (CAR/CMO: 60–30 min before).

    Parameters
    ----------
    row : StationRecord
        TAF row.
    profile : StationHealthProfile
        Thresholds.

    Returns
    -------
    bool | None
        Timely flag, or None when validity cannot be parsed.
    """
    start = _taf_validity_start(row)
    if start is None:
        return None
    lead = (start - row.ingested_at).total_seconds()
    return (
        profile.taf_timely_min_before_validity_seconds
        <= lead
        <= profile.taf_timely_max_before_validity_seconds
    )


def _syntax_ok(row: StationRecord) -> bool:
    """
    Approximate TAC syntax validity from stored lint errors.

    Parameters
    ----------
    row : StationRecord
        Observation.

    Returns
    -------
    bool
        True when no lint errors recorded.
    """
    return int(row.lint_error_count or 0) == 0


def _xsd_ok(row: StationRecord) -> bool | None:
    """
    IWXXM XSD pass from convert_ok when known.

    Parameters
    ----------
    row : StationRecord
        Observation.

    Returns
    -------
    bool | None
        Pass flag, or None when unknown.
    """
    if row.convert_ok is None:
        return None
    return bool(row.convert_ok)


def _dim(
    *,
    metric_id: str,
    label: str,
    numerator: int,
    denominator: int,
    band: Band,
    profile: StationHealthProfile,
    notes: str = "",
    score_pct: float | None = None,
    schematron_commit: str | None = None,
) -> Tier1Dimension:
    """
    Build one dimension row.

    Parameters
    ----------
    metric_id : str
        Metric id.
    label : str
        Label.
    numerator : int
        Numerator.
    denominator : int
        Denominator.
    band : Band
        Band.
    profile : StationHealthProfile
        Profile for citations.
    notes : str
        Notes.
    score_pct : float | None
        Optional explicit score.
    schematron_commit : str | None
        Optional Schematron commit.

    Returns
    -------
    Tier1Dimension
        Dimension payload.
    """
    return Tier1Dimension(
        id=metric_id,
        label=label,
        score_pct=score_pct,
        band=band,
        numerator=numerator,
        denominator=denominator,
        source=profile.sources.get(metric_id, ""),
        notes=notes,
        schematron_commit=schematron_commit,
    )


def compute_tier1_dimensions(
    *,
    icao: str,
    rows: list[StationRecord],
    window_key: str,
    window_start: datetime,
    window_end: datetime,
    schedule: StationSchedule | None = None,
    profile: StationHealthProfile | None = None,
) -> list[dict[str, Any]]:
    """
    Compute Tier 1 dimensions for one station window.

    Parameters
    ----------
    icao : str
        Station ICAO.
    rows : list[StationRecord]
        Window observations.
    window_key : str
        Window id (for notes only).
    window_start : datetime
        Window start UTC.
    window_end : datetime
        Window end UTC.
    schedule : StationSchedule | None
        Optional preloaded schedule.
    profile : StationHealthProfile | None
        Optional profile.

    Returns
    -------
    list[dict[str, Any]]
        Serialisable dimension rows.
    """
    _ = window_key
    profile = profile or load_station_health_profile()
    schedule = schedule if schedule is not None else get_station_schedule(icao)
    metars = [r for r in rows if r.product == "metar"]
    tafs = [r for r in rows if r.product == "taf"]
    non_nil_metars = [r for r in metars if not _is_nil(r.tac_text)]
    dims: list[Tier1Dimension] = []

    # 1 + 3 availability
    if schedule is None:
        dims.append(
            _dim(
                metric_id="metar_availability",
                label="METAR availability",
                numerator=0,
                denominator=0,
                band="grey",
                profile=profile,
                notes="No schedule registry row (SH-001); not graded",
                score_pct=None,
            )
        )
        dims.append(
            _dim(
                metric_id="taf_availability",
                label="TAF availability",
                numerator=0,
                denominator=0,
                band="grey",
                profile=profile,
                notes="No schedule registry row (SH-001); not graded",
                score_pct=None,
            )
        )
    else:
        expected_m = expected_metar_slots(schedule, window_start=window_start, window_end=window_end)
        actual_m = len(non_nil_metars)
        pct_m = (100.0 * actual_m / expected_m) if expected_m > 0 else (0.0 if actual_m == 0 else 101.0)
        dims.append(
            _dim(
                metric_id="metar_availability",
                label="METAR availability",
                numerator=actual_m,
                denominator=expected_m,
                band=availability_band(pct_m, profile) if expected_m > 0 else ("pink" if actual_m else "grey"),
                profile=profile,
                score_pct=round(pct_m, 2) if expected_m > 0 else None,
                notes="non-NIL METARs ÷ expected slots within operating hours",
            )
        )
        expected_t = expected_taf_cycles(schedule, window_start=window_start, window_end=window_end)
        actual_t = len(tafs)
        pct_t = (100.0 * actual_t / expected_t) if expected_t > 0 else (0.0 if actual_t == 0 else 101.0)
        dims.append(
            _dim(
                metric_id="taf_availability",
                label="TAF availability",
                numerator=actual_t,
                denominator=expected_t,
                band=availability_band(pct_t, profile) if expected_t > 0 else ("pink" if actual_t else "grey"),
                profile=profile,
                score_pct=round(pct_t, 2) if expected_t > 0 else None,
                notes="TAFs ÷ scheduled cycles",
            )
        )

    # 2 METAR timeliness (SH-012: n/a when 0 reports)
    if not metars:
        dims.append(
            _dim(
                metric_id="metar_timeliness",
                label="METAR timeliness index",
                numerator=0,
                denominator=0,
                band="n/a",
                profile=profile,
                notes="T2I-observed (ingested_at); no METAR reports in window",
                score_pct=None,
            )
        )
    else:
        timely = 0
        considered = 0
        for row in metars:
            considered += 1
            if _metar_timely(row, max_delay_s=profile.metar_timely_max_seconds):
                timely += 1
        pct = 100.0 * timely / considered
        dims.append(
            _dim(
                metric_id="metar_timeliness",
                label="METAR timeliness index",
                numerator=timely,
                denominator=considered,
                band=rate_band(pct, compliant=profile.timeliness_index_compliant_pct),
                profile=profile,
                score_pct=round(pct, 2),
                notes="T2I-observed received_at=ingested_at; ≤6 min (EUR Doc 018)",
            )
        )

    # 4 TAF timeliness
    if not tafs:
        dims.append(
            _dim(
                metric_id="taf_timeliness",
                label="TAF timeliness",
                numerator=0,
                denominator=0,
                band="n/a",
                profile=profile,
                notes="T2I-observed; no TAF reports in window",
                score_pct=None,
            )
        )
    else:
        timely_t = 0
        considered_t = 0
        for row in tafs:
            flag = _taf_timely(row, profile)
            if flag is None:
                continue
            considered_t += 1
            if flag:
                timely_t += 1
        pct_tt = (100.0 * timely_t / considered_t) if considered_t else None
        dims.append(
            _dim(
                metric_id="taf_timeliness",
                label="TAF timeliness",
                numerator=timely_t,
                denominator=considered_t,
                band=rate_band(pct_tt, compliant=profile.timeliness_index_compliant_pct),
                profile=profile,
                score_pct=None if pct_tt is None else round(pct_tt, 2),
                notes="T2I-observed; 60–30 min before validity (CAR/CMO v1)",
            )
        )

    # 5 TAC syntax
    all_rows = list(rows)
    if not all_rows:
        dims.append(
            _dim(
                metric_id="tac_syntax_validity",
                label="TAC syntax validity",
                numerator=0,
                denominator=0,
                band="n/a",
                profile=profile,
                score_pct=None,
            )
        )
    else:
        ok_syn = sum(1 for r in all_rows if _syntax_ok(r))
        pct_s = 100.0 * ok_syn / len(all_rows)
        dims.append(
            _dim(
                metric_id="tac_syntax_validity",
                label="TAC syntax validity",
                numerator=ok_syn,
                denominator=len(all_rows),
                band="A" if pct_s >= 100.0 else "F",
                profile=profile,
                score_pct=round(pct_s, 2),
                notes="lint_error_count == 0 as syntax proxy",
            )
        )

    # 6 + 7 IWXXM XSD / Schematron
    convert_known = [r for r in all_rows if r.convert_ok is not None]
    if not convert_known:
        dims.append(
            _dim(
                metric_id="iwxxm_xsd_pass",
                label="IWXXM XSD pass rate",
                numerator=0,
                denominator=0,
                band="n/a",
                profile=profile,
                score_pct=None,
                notes="No convert_ok samples in window",
            )
        )
        dims.append(
            _dim(
                metric_id="iwxxm_schematron_pass",
                label="IWXXM Schematron pass rate",
                numerator=0,
                denominator=0,
                band="n/a" if profile.schematron_commit else "grey",
                profile=profile,
                score_pct=None,
                notes=(
                    "Schematron commit missing — incomplete (SH-021)"
                    if not profile.schematron_commit
                    else "No convert_ok samples; commit recorded for reproducibility"
                ),
                schematron_commit=profile.schematron_commit or None,
            )
        )
    else:
        xsd_ok = sum(1 for r in convert_known if _xsd_ok(r))
        pct_x = 100.0 * xsd_ok / len(convert_known)
        dims.append(
            _dim(
                metric_id="iwxxm_xsd_pass",
                label="IWXXM XSD pass rate",
                numerator=xsd_ok,
                denominator=len(convert_known),
                band="A" if pct_x >= 100.0 else "F",
                profile=profile,
                score_pct=round(pct_x, 2),
            )
        )
        # Schematron: same convert_ok proxy until dedicated flags exist; commit required.
        sch_notes = "convert_ok proxy until dedicated Schematron flags are stored"
        sch_band: Band
        if not profile.schematron_commit:
            sch_band = "grey"
            sch_notes = "Schematron commit missing — incomplete (SH-021)"
            pct_sch: float | None = None
            num_sch = 0
            den_sch = 0
        else:
            pct_sch = pct_x
            num_sch = xsd_ok
            den_sch = len(convert_known)
            sch_band = "A" if pct_sch >= 100.0 else "F"
        dims.append(
            _dim(
                metric_id="iwxxm_schematron_pass",
                label="IWXXM Schematron pass rate",
                numerator=num_sch,
                denominator=den_sch,
                band=sch_band,
                profile=profile,
                score_pct=None if pct_sch is None else round(pct_sch, 2),
                notes=sch_notes,
                schematron_commit=profile.schematron_commit or None,
            )
        )

    # 8 METAR rule conformance
    if not metars:
        dims.append(
            _dim(
                metric_id="metar_rule_conformance",
                label="METAR rule-conformance rate",
                numerator=0,
                denominator=0,
                band="n/a",
                profile=profile,
                score_pct=None,
            )
        )
    else:
        ok_r = sum(1 for r in metars if metar_rule_conformance_pass(r.tac_text))
        pct_r = 100.0 * ok_r / len(metars)
        dims.append(
            _dim(
                metric_id="metar_rule_conformance",
                label="METAR rule-conformance rate",
                numerator=ok_r,
                denominator=len(metars),
                band="A" if pct_r >= 100.0 else "F",
                profile=profile,
                score_pct=round(pct_r, 2),
            )
        )

    # 9 TAF rule conformance
    if not tafs:
        dims.append(
            _dim(
                metric_id="taf_rule_conformance",
                label="TAF rule-conformance rate",
                numerator=0,
                denominator=0,
                band="n/a",
                profile=profile,
                score_pct=None,
            )
        )
    else:
        ok_tr = sum(1 for r in tafs if taf_rule_conformance_pass(r.tac_text))
        pct_tr = 100.0 * ok_tr / len(tafs)
        dims.append(
            _dim(
                metric_id="taf_rule_conformance",
                label="TAF rule-conformance rate",
                numerator=ok_tr,
                denominator=len(tafs),
                band="A" if pct_tr >= 100.0 else "F",
                profile=profile,
                score_pct=round(pct_tr, 2),
            )
        )

    return [asdict(d) for d in dims]


def tier2_counts(rows: list[StationRecord]) -> dict[str, Any]:
    """
    Tier 2 counts / flags only (no grade thresholds).

    Parameters
    ----------
    rows : list[StationRecord]
        Window rows.

    Returns
    -------
    dict[str, Any]
        Count maps and rates.
    """
    nil_n = sum(1 for r in rows if _is_nil(r.tac_text))
    cor_n = sum(1 for r in rows if re.search(r"\bCOR\b", r.tac_text or "", re.I))
    amd_n = sum(1 for r in rows if re.search(r"\bAMD\b", r.tac_text or "", re.I))
    return {
        "nil_count": nil_n,
        "cor_count": cor_n,
        "amd_count": amd_n,
        "report_count": len(rows),
        "notes": "Tier 2 counts only — no official grade thresholds",
    }


__all__ = [
    "Tier1Dimension",
    "availability_band",
    "compute_tier1_dimensions",
    "rate_band",
    "tier2_counts",
]
