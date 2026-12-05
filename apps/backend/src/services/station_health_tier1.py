"""Tier 1 station-by-station health dimensions (F39 / SH-00x)."""

from __future__ import annotations

import re
from dataclasses import asdict
from datetime import datetime
from typing import Any

from src.services.station_health_profile import StationHealthProfile, load_station_health_profile
from src.services.station_health_schedule import StationSchedule, get_station_schedule
from src.services.station_health_tier1_core import (
    Tier1Dimension,
    _is_nil,
    _xsd_ok,
    availability_band,
    rate_band,
)
from src.services.station_health_tier1_dims import (
    availability_dimensions,
    iwxxm_dimensions,
    metar_timeliness_dimension,
    rule_conformance_dimensions,
    syntax_dimension,
    taf_timeliness_dimension,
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
    dims.extend(
        availability_dimensions(
            schedule=schedule,
            non_nil_metars=non_nil_metars,
            tafs=tafs,
            window_start=window_start,
            window_end=window_end,
            profile=profile,
        )
    )
    dims.append(metar_timeliness_dimension(metars, profile))
    dims.append(taf_timeliness_dimension(tafs, profile))
    dims.append(syntax_dimension(rows, profile))
    dims.extend(iwxxm_dimensions(rows, profile))
    dims.extend(rule_conformance_dimensions(metars, tafs, profile))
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

