"""List-row helpers for the in-memory station health store (F39)."""

from __future__ import annotations

from typing import Any

from src.services.station_health_aggregate import enrich_station_window
from src.services.station_health_types import StationMeta, StationRecord
from src.services.station_health_wmo_region import wmo_region_for_icao


def station_list_row(
    *,
    icao: str,
    meta: StationMeta,
    icao_rows: list[StationRecord],
    window_key: str,
) -> dict[str, Any] | None:
    """
    Build one list-row dict, or ``None`` without reports in the window.

    Parameters
    ----------
    icao : str
        Station ICAO.
    meta : StationMeta
        Registry metadata.
    icao_rows : list[StationRecord]
        Windowed observations for the station.
    window_key : str
        Availability window id.

    Returns
    -------
    dict[str, Any] | None
        Public list row, or ``None`` without reports.

    """
    # Registry rows with no observations in the selected window must not appear
    # as F / 0% phantoms on the public list. [Corpus: product §F39]
    if not icao_rows:
        return None
    wmo_region = wmo_region_for_icao(icao, country=meta.country)
    enriched = enrich_station_window(
        meta=meta,
        rows=icao_rows,
        window_key=window_key,
    )
    return {
        "icao": icao,
        "name": meta.name,
        "wmo_region": wmo_region,
        "overall_grade": enriched["overall_grade"],
        "overall_score": enriched["overall_score"],
        "products": enriched["products"],
        "maintenance_tag_counts": enriched["maintenance_tag_counts"],
        "file_format_counts": enriched["file_format_counts"],
        "issue_code_counts": enriched["issue_code_counts"],
        "centennial_metrics": enriched["centennial_metrics"],
        "tier1_dimensions": enriched.get("tier1_dimensions") or [],
        "tier2_counts": enriched.get("tier2_counts") or {},
        "grading_profile": enriched.get("grading_profile") or "car-cmo-v1",
    }


__all__ = ["station_list_row"]
