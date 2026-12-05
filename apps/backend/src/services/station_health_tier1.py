"""Tier 1 station-by-station health dimensions (F39 / SH-00x)."""

from __future__ import annotations

import re
from dataclasses import asdict
from datetime import datetime
from typing import Any

from src.services.station_health_profile import StationHealthProfile, load_station_health_profile
from src.services.station_health_rules import metar_rule_conformance_pass, taf_rule_conformance_pass
from src.services.station_health_schedule import (
    StationSchedule,
    expected_metar_slots,
    expected_taf_cycles,
    get_station_schedule,
)
from src.services.station_health_tier1_core import (
    Band,
    Tier1Dimension,
    _dim,
    _is_nil,
    _metar_timely,
    _syntax_ok,
    _taf_timely,
    _xsd_ok,
    availability_band,
    rate_band,
)
from src.services.station_health_types import StationRecord

# Re-export for tests and aggregate callers.
__all__ = [
    "Tier1Dimension",
    "_xsd_ok",
    "availability_band",
    "compute_tier1_dimensions",
    "rate_band",
    "tier2_counts",
]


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
                notes="T2I-observed; 60-30 min before validity (CAR/CMO v1)",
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


