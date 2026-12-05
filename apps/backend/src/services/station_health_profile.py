"""Load CAR/CMO station-health threshold profile (F39)."""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any, Final, cast

_DEFAULT_PROFILE_PATH: Final[Path] = (
    Path(__file__).resolve().parents[4] / "config" / "profiles" / "station-health" / "car-cmo-v1.json"
)


@dataclass(frozen=True, slots=True)
class StationHealthProfile:
    """
    Versioned threshold profile for Tier 1 grading.

    Attributes
    ----------
    profile_id : str
        Profile identifier.
    icao_availability_compliant_pct : float
        ICAO compliant availability line (95).
    wdqms_normal_pct : float
        WDQMS green band floor (80).
    wdqms_orange_pct : float
        WDQMS orange band floor (30).
    timeliness_index_compliant_pct : float
        Timeliness index compliant line (95).
    metar_timely_max_seconds : int
        Max delay for timely METAR (360).
    taf_timely_min_before_validity_seconds : int
        Min seconds before validity for timely TAF (1800).
    taf_timely_max_before_validity_seconds : int
        Max seconds before validity (Annex 3 1 h) (3600).
    sources : dict[str, str]
        Citation strings per metric id.
    schematron_commit : str
        Pinned Schematron commit (may be empty → incomplete).
    """

    profile_id: str
    icao_availability_compliant_pct: float
    wdqms_normal_pct: float
    wdqms_orange_pct: float
    timeliness_index_compliant_pct: float
    metar_timely_max_seconds: int
    taf_timely_min_before_validity_seconds: int
    taf_timely_max_before_validity_seconds: int
    sources: dict[str, str]
    schematron_commit: str


def _default_sources() -> dict[str, str]:
    """
    Built-in citation map when the profile file is incomplete.

    Returns
    -------
    dict[str, str]
        Metric id → source string.
    """
    return {
        "metar_availability": "APAC MET SG/28-02; GREPECAS 12/64; WDQMS 80/30",
        "metar_timeliness": "EUR Doc 018 (T2I-observed received_at)",
        "taf_availability": "CAR/SAM ANP; regional 95% line",
        "taf_timeliness": "Annex 3 filing window; CAR/SAM ≥30 min before validity",
        "tac_syntax_validity": "WMO-No. 306 FM 15/16/51",
        "iwxxm_xsd_pass": "WMO-No. 306 FM 205; IWXXM 2025-2",
        "iwxxm_schematron_pass": "EUR Doc 018 originator/translator Schematron validate",
        "metar_rule_conformance": "Annex 3 App 3 / PANS-MET deterministic checks",
        "taf_rule_conformance": "Annex 3 ch. 6 structural checks",
    }


@lru_cache(maxsize=4)
def load_station_health_profile(path_str: str | None = None) -> StationHealthProfile:
    """
    Load the station-health threshold profile.

    Parameters
    ----------
    path_str : str | None
        Optional path override.

    Returns
    -------
    StationHealthProfile
        Profile with CAR/CMO defaults when the file is missing.
    """
    path = (
        Path(path_str)
        if path_str
        else Path(os.environ.get("STATION_HEALTH_PROFILE_PATH", "").strip() or _DEFAULT_PROFILE_PATH)
    )
    data: dict[str, Any] = {}
    if path.is_file():
        try:
            loaded: object = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(loaded, dict):
                data = cast(dict[str, Any], loaded)
        except (OSError, json.JSONDecodeError):
            data = {}
    sources_raw: object = data.get("sources")
    sources = dict(_default_sources())
    if isinstance(sources_raw, dict):
        typed_sources = cast(dict[object, object], sources_raw)
        sources.update({str(k): str(v) for k, v in typed_sources.items()})
    commit = os.environ.get("STATION_HEALTH_SCHEMATRON_COMMIT", "").strip()
    if not commit:
        commit = str(data.get("schematron_commit") or "").strip()
    return StationHealthProfile(
        profile_id=str(data.get("profile_id") or "car-cmo-v1"),
        icao_availability_compliant_pct=float(data.get("icao_availability_compliant_pct") or 95.0),
        wdqms_normal_pct=float(data.get("wdqms_normal_pct") or 80.0),
        wdqms_orange_pct=float(data.get("wdqms_orange_pct") or 30.0),
        timeliness_index_compliant_pct=float(data.get("timeliness_index_compliant_pct") or 95.0),
        metar_timely_max_seconds=int(data.get("metar_timely_max_seconds") or 360),
        taf_timely_min_before_validity_seconds=int(data.get("taf_timely_min_before_validity_seconds") or 1800),
        taf_timely_max_before_validity_seconds=int(data.get("taf_timely_max_before_validity_seconds") or 3600),
        sources=sources,
        schematron_commit=commit,
    )


def clear_profile_cache() -> None:
    """Clear profile LRU cache (tests)."""
    load_station_health_profile.cache_clear()


__all__ = [
    "StationHealthProfile",
    "clear_profile_cache",
    "load_station_health_profile",
]
