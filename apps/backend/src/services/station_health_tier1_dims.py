"""Tier 1 dimension section builders (F39 / SH-00x)."""

from __future__ import annotations

from datetime import datetime

from src.services.station_health_profile import StationHealthProfile
from src.services.station_health_rules import metar_rule_conformance_pass, taf_rule_conformance_pass
from src.services.station_health_schedule import (
    StationSchedule,
    expected_metar_slots,
    expected_taf_cycles,
)
from src.services.station_health_tier1_core import (
    Band,
    Tier1Dimension,
    _dim,
    _metar_timely,
    _syntax_ok,
    _taf_timely,
    _xsd_ok,
    availability_band,
    rate_band,
)
from src.services.station_health_types import StationRecord


def availability_dimensions(
    *,
    schedule: StationSchedule | None,
    non_nil_metars: list[StationRecord],
    tafs: list[StationRecord],
    window_start: datetime,
    window_end: datetime,
    profile: StationHealthProfile,
) -> list[Tier1Dimension]:
    """
    Build METAR/TAF availability dimensions (SH-001).

    Parameters
    ----------
    schedule : StationSchedule | None
        Station schedule, or None for grey SH-001.
    non_nil_metars : list[StationRecord]
        Non-NIL METAR rows in the window.
    tafs : list[StationRecord]
        TAF rows in the window.
    window_start : datetime
        Window start UTC.
    window_end : datetime
        Window end UTC.
    profile : StationHealthProfile
        Threshold and citation profile.

    Returns
    -------
    list[Tier1Dimension]
        METAR and TAF availability dimensions.
    """
    if schedule is None:
        note = "No schedule registry row (SH-001); not graded"
        return [
            _dim(
                metric_id="metar_availability",
                label="METAR availability",
                numerator=0,
                denominator=0,
                band="grey",
                profile=profile,
                notes=note,
                score_pct=None,
            ),
            _dim(
                metric_id="taf_availability",
                label="TAF availability",
                numerator=0,
                denominator=0,
                band="grey",
                profile=profile,
                notes=note,
                score_pct=None,
            ),
        ]
    expected_m = expected_metar_slots(schedule, window_start=window_start, window_end=window_end)
    actual_m = len(non_nil_metars)
    pct_m = (100.0 * actual_m / expected_m) if expected_m > 0 else (0.0 if actual_m == 0 else 101.0)
    expected_t = expected_taf_cycles(schedule, window_start=window_start, window_end=window_end)
    actual_t = len(tafs)
    pct_t = (100.0 * actual_t / expected_t) if expected_t > 0 else (0.0 if actual_t == 0 else 101.0)
    return [
        _dim(
            metric_id="metar_availability",
            label="METAR availability",
            numerator=actual_m,
            denominator=expected_m,
            band=availability_band(pct_m, profile) if expected_m > 0 else ("pink" if actual_m else "grey"),
            profile=profile,
            score_pct=round(pct_m, 2) if expected_m > 0 else None,
            notes="non-NIL METARs ÷ expected slots within operating hours",
        ),
        _dim(
            metric_id="taf_availability",
            label="TAF availability",
            numerator=actual_t,
            denominator=expected_t,
            band=availability_band(pct_t, profile) if expected_t > 0 else ("pink" if actual_t else "grey"),
            profile=profile,
            score_pct=round(pct_t, 2) if expected_t > 0 else None,
            notes="TAFs ÷ scheduled cycles",
        ),
    ]


def metar_timeliness_dimension(
    metars: list[StationRecord],
    profile: StationHealthProfile,
) -> Tier1Dimension:
    """
    Build METAR timeliness index dimension.

    Parameters
    ----------
    metars : list[StationRecord]
        METAR rows in the window.
    profile : StationHealthProfile
        Threshold profile.

    Returns
    -------
    Tier1Dimension
        METAR timeliness dimension.
    """
    if not metars:
        return _dim(
            metric_id="metar_timeliness",
            label="METAR timeliness index",
            numerator=0,
            denominator=0,
            band="n/a",
            profile=profile,
            notes="T2I-observed (ingested_at); no METAR reports in window",
            score_pct=None,
        )
    timely = sum(
        1 for row in metars if _metar_timely(row, max_delay_s=profile.metar_timely_max_seconds)
    )
    considered = len(metars)
    pct = 100.0 * timely / considered
    return _dim(
        metric_id="metar_timeliness",
        label="METAR timeliness index",
        numerator=timely,
        denominator=considered,
        band=rate_band(pct, compliant=profile.timeliness_index_compliant_pct),
        profile=profile,
        score_pct=round(pct, 2),
        notes="T2I-observed received_at=ingested_at; ≤6 min (EUR Doc 018)",
    )


def taf_timeliness_dimension(
    tafs: list[StationRecord],
    profile: StationHealthProfile,
) -> Tier1Dimension:
    """
    Build TAF timeliness dimension.

    Parameters
    ----------
    tafs : list[StationRecord]
        TAF rows in the window.
    profile : StationHealthProfile
        Threshold profile.

    Returns
    -------
    Tier1Dimension
        TAF timeliness dimension.
    """
    if not tafs:
        return _dim(
            metric_id="taf_timeliness",
            label="TAF timeliness",
            numerator=0,
            denominator=0,
            band="n/a",
            profile=profile,
            notes="T2I-observed; no TAF reports in window",
            score_pct=None,
        )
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
    return _dim(
        metric_id="taf_timeliness",
        label="TAF timeliness",
        numerator=timely_t,
        denominator=considered_t,
        band=rate_band(pct_tt, compliant=profile.timeliness_index_compliant_pct),
        profile=profile,
        score_pct=None if pct_tt is None else round(pct_tt, 2),
        notes="T2I-observed; 60-30 min before validity (CAR/CMO v1)",
    )


def syntax_dimension(rows: list[StationRecord], profile: StationHealthProfile) -> Tier1Dimension:
    """
    Build TAC syntax validity dimension.

    Parameters
    ----------
    rows : list[StationRecord]
        All product rows in the window.
    profile : StationHealthProfile
        Threshold profile.

    Returns
    -------
    Tier1Dimension
        TAC syntax validity dimension.
    """
    if not rows:
        return _dim(
            metric_id="tac_syntax_validity",
            label="TAC syntax validity",
            numerator=0,
            denominator=0,
            band="n/a",
            profile=profile,
            score_pct=None,
        )
    ok_syn = sum(1 for r in rows if _syntax_ok(r))
    pct_s = 100.0 * ok_syn / len(rows)
    return _dim(
        metric_id="tac_syntax_validity",
        label="TAC syntax validity",
        numerator=ok_syn,
        denominator=len(rows),
        band="A" if pct_s >= 100.0 else "F",
        profile=profile,
        score_pct=round(pct_s, 2),
        notes="lint_error_count == 0 as syntax proxy",
    )


def iwxxm_dimensions(
    rows: list[StationRecord],
    profile: StationHealthProfile,
) -> list[Tier1Dimension]:
    """
    Build IWXXM XSD and Schematron dimensions.

    Parameters
    ----------
    rows : list[StationRecord]
        All product rows in the window.
    profile : StationHealthProfile
        Threshold profile (includes Schematron commit).

    Returns
    -------
    list[Tier1Dimension]
        XSD and Schematron dimension rows.
    """
    convert_known = [r for r in rows if r.convert_ok is not None]
    if not convert_known:
        sch_note = (
            "Schematron commit missing — incomplete (SH-021)"
            if not profile.schematron_commit
            else "No convert_ok samples; commit recorded for reproducibility"
        )
        return [
            _dim(
                metric_id="iwxxm_xsd_pass",
                label="IWXXM XSD pass rate",
                numerator=0,
                denominator=0,
                band="n/a",
                profile=profile,
                score_pct=None,
                notes="No convert_ok samples in window",
            ),
            _dim(
                metric_id="iwxxm_schematron_pass",
                label="IWXXM Schematron pass rate",
                numerator=0,
                denominator=0,
                band="n/a" if profile.schematron_commit else "grey",
                profile=profile,
                score_pct=None,
                notes=sch_note,
                schematron_commit=profile.schematron_commit or None,
            ),
        ]
    xsd_ok = sum(1 for r in convert_known if _xsd_ok(r))
    pct_x = 100.0 * xsd_ok / len(convert_known)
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
    return [
        _dim(
            metric_id="iwxxm_xsd_pass",
            label="IWXXM XSD pass rate",
            numerator=xsd_ok,
            denominator=len(convert_known),
            band="A" if pct_x >= 100.0 else "F",
            profile=profile,
            score_pct=round(pct_x, 2),
        ),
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
        ),
    ]


def rule_conformance_dimensions(
    metars: list[StationRecord],
    tafs: list[StationRecord],
    profile: StationHealthProfile,
) -> list[Tier1Dimension]:
    """
    Build METAR/TAF rule-conformance dimensions.

    Parameters
    ----------
    metars : list[StationRecord]
        METAR rows in the window.
    tafs : list[StationRecord]
        TAF rows in the window.
    profile : StationHealthProfile
        Threshold profile.

    Returns
    -------
    list[Tier1Dimension]
        Rule-conformance dimension rows.
    """
    out: list[Tier1Dimension] = []
    if not metars:
        out.append(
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
        out.append(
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
    if not tafs:
        out.append(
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
        out.append(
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
    return out


__all__ = [
    "availability_dimensions",
    "iwxxm_dimensions",
    "metar_timeliness_dimension",
    "rule_conformance_dimensions",
    "syntax_dimension",
    "taf_timeliness_dimension",
]
