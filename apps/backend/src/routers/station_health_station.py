"""Per-station Station health routes: typeahead search and Tier 1 series (F39 / FR-081).

Mounted before ``/station-health/{icao}`` so ``stations`` is not captured as an
ICAO path parameter. [Corpus: api §Station health]
"""

from __future__ import annotations

from typing import cast

from fastapi import APIRouter, HTTPException, Query

from src.routers.station_health_http import _as_float, _as_int, _as_optional_str, _as_str
from src.schemas.station_health import (
    StationHealthSeriesPointModel,
    StationHealthSeriesResponse,
    StationHealthStationSearchItemModel,
    StationHealthStationSearchResponse,
)
from src.services.station_health_search import normalize_query
from src.services.station_health_series import resolve_series_params
from src.services.station_health_store import get_station_health_store
from src.services.station_health_wmo_region import wmo_region_for_icao

router = APIRouter(prefix="/api/v1", tags=["Station health"])


def _grades_by_icao(icaos: tuple[str, ...]) -> dict[str, str]:
    """
    Look up 6h overall grades for the matched stations.

    Parameters
    ----------
    icaos : tuple[str, ...]
        Upper-case ICAO codes.

    Returns
    -------
    dict[str, str]
        Grade by ICAO for stations that have graded records.
    """
    if not icaos:
        return {}
    payload = cast(
        dict[str, object],
        get_station_health_store().list_stations(window_key="6h", icao_filter=icaos, limit=5000),
    )
    grades: dict[str, str] = {}
    stations_raw = payload.get("stations")
    if not isinstance(stations_raw, list):
        return grades
    for item_raw in cast(list[object], stations_raw):
        if not isinstance(item_raw, dict):
            continue
        item = cast(dict[str, object], item_raw)
        grade = item.get("overall_grade")
        if grade is not None:
            grades[_as_str(item.get("icao")).upper()] = _as_str(grade)
    return grades


@router.get(
    "/station-health/stations",
    response_model=StationHealthStationSearchResponse,
    summary="Search stations for the Station health typeahead",
    responses={400: {"description": "Invalid q"}},
)
def search_station_health_stations(
    q: str = Query(description="Free text (1-32 chars): ICAO prefix or station name substring"),
    limit: int = Query(default=20, ge=1, le=50, description="Max candidates (default 20, max 50)"),
) -> StationHealthStationSearchResponse:
    """
    Serve typeahead candidates: exact ICAO first, then ICAO prefix A-Z, then name A-Z.

    Parameters
    ----------
    q : str
        Free-text query.
    limit : int
        Maximum candidates.

    Returns
    -------
    StationHealthStationSearchResponse
        Ordered candidates with the 6h overall grade when available.
    """
    try:
        query = normalize_query(q)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if query is None:
        raise HTTPException(status_code=400, detail="q must contain at least one character")
    rows = get_station_health_store().search_stations(query, limit)
    matches = [cast(dict[str, object], row) for row in rows]
    icaos = tuple(_as_str(row.get("icao")).upper() for row in matches)
    grades = _grades_by_icao(icaos)
    stations = [
        StationHealthStationSearchItemModel(
            icao=icao,
            name=_as_optional_str(row.get("name")),
            wmo_region=wmo_region_for_icao(icao, country=_as_optional_str(row.get("country"))),
            overall_grade=grades.get(icao),
        )
        for icao, row in zip(icaos, matches, strict=True)
    ]
    return StationHealthStationSearchResponse(stations=stations)


@router.get(
    "/station-health/{icao}/series",
    response_model=StationHealthSeriesResponse,
    summary="Per-station Tier 1 metric series",
    responses={
        400: {"description": "Invalid metric, window, or bucket"},
        404: {"description": "Unknown station"},
    },
)
def get_station_health_series(
    icao: str,
    metric: str = Query(description="Tier 1 metric id, for example metar_availability"),
    window: str | None = Query(default=None, description="6h, 1d, 30d (default), or 90d"),
    bucket: str | None = Query(default=None, description="1h (6h / 1d windows only) or 1d; defaults per window"),
) -> StationHealthSeriesResponse:
    """
    Serve one Tier 1 metric for one station as fixed-length time buckets.

    Parameters
    ----------
    icao : str
        Station ICAO.
    metric : str
        Tier 1 metric id.
    window : str | None
        Window id.
    bucket : str | None
        Bucket id.

    Returns
    -------
    StationHealthSeriesResponse
        Series payload for the sparkline.
    """
    try:
        metric_key, window_key, bucket_key = resolve_series_params(metric, window, bucket)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    series_raw = get_station_health_store().get_station_series(icao, metric_key, window_key, bucket_key)
    if series_raw is None:
        raise HTTPException(status_code=404, detail="Unknown station")
    series = cast(dict[str, object], series_raw)
    points: list[StationHealthSeriesPointModel] = []
    points_raw = series.get("points")
    if isinstance(points_raw, list):
        for point_raw in cast(list[object], points_raw):
            if not isinstance(point_raw, dict):
                continue
            point = cast(dict[str, object], point_raw)
            score_raw = point.get("score_pct")
            points.append(
                StationHealthSeriesPointModel(
                    t=_as_str(point.get("t")),
                    score_pct=None if score_raw is None else _as_float(score_raw),
                    band=_as_str(point.get("band"), "n/a"),
                    numerator=_as_int(point.get("numerator")),
                    denominator=_as_int(point.get("denominator")),
                )
            )
    return StationHealthSeriesResponse(
        icao=_as_str(series.get("icao")),
        metric=_as_str(series.get("metric"), metric_key),
        window=_as_str(series.get("window"), window_key),
        bucket=_as_str(series.get("bucket"), bucket_key),
        computed_at=_as_str(series.get("computed_at")),
        points=points,
    )
