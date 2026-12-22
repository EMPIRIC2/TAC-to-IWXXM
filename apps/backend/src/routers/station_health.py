"""Public station health dashboard API (F39)."""

from __future__ import annotations

from typing import cast

from fastapi import APIRouter, HTTPException, Query

from src.routers.station_health_http import (
    _as_float,
    _as_int,
    _as_optional_str,
    _as_str,
    _centennial_models,
    _count_map,
    _product_models,
    _products_from_raw,
    _tier1_models,
    _tier2_map,
)
from src.schemas.station_health import (
    StationHealthDetailResponse,
    StationHealthListResponse,
    StationHealthMetricsResponse,
    StationHealthSummaryModel,
    StationListItemModel,
    StationMetricDefinitionModel,
    StationWindowModel,
)
from src.services.station_health_metrics import WINDOW_SECONDS
from src.services.station_health_search import normalize_query, parse_icao_filter
from src.services.station_health_store import get_station_health_store
from src.services.station_health_wmo_region import normalize_wmo_region

router = APIRouter(prefix="/api/v1", tags=["Station health"])


@router.get(
    "/station-health/metrics",
    response_model=StationHealthMetricsResponse,
    summary="List station health metric definitions",
)
def list_station_health_metrics() -> StationHealthMetricsResponse:
    """
    Serve the extensible metrics registry for dashboard cards.

    Returns
    -------
    object
        Return value.
    """
    rows = get_station_health_store().list_metrics()
    metrics: list[StationMetricDefinitionModel] = []
    for row_raw in rows:
        row = cast(dict[str, object], row_raw)
        metrics.append(
            StationMetricDefinitionModel(
                id=_as_str(row.get("id")),
                label=_as_str(row.get("label")),
                description=_as_str(row.get("description")),
                unit=_as_optional_str(row.get("unit")),
                higher_is_better=bool(row.get("higher_is_better", True)),
            )
        )
    return StationHealthMetricsResponse(metrics=metrics)


@router.get(
    "/station-health",
    response_model=StationHealthListResponse,
    summary="List station health grades",
    responses={400: {"description": "Invalid window, region, icao, or q"}},
)
def list_station_health(
    window: str = Query(
        default="6h",
        description="Time window: 6h, 1d, 30d, or 90d",
    ),
    product: str | None = Query(default=None, description="Optional product filter"),
    grade: str | None = Query(default=None, description="Optional letter grade filter"),
    region: str | None = Query(
        default=None,
        description="Optional WMO region filter: I, II, III, IV, V, VI, or unknown",
    ),
    limit: int = Query(
        default=100,
        ge=1,
        le=5000,
        description="Max stations to return (up to 5000 when filtering by region, icao, or q)",
    ),
    icao: str | None = Query(
        default=None,
        description=(
            "Comma-separated ICAO list (max 50). Entries are 2-4 letters or digits, "
            "case-insensitive, with an optional trailing * for a prefix match (MK*)."
        ),
    ),
    q: str | None = Query(
        default=None,
        description="Free text (1-32 chars, case-insensitive): ICAO prefix or station name substring",
    ),
) -> StationHealthListResponse:
    """
    Serve station report cards for one availability window.

    The ``icao`` and ``q`` filters narrow the station registry before grading.

    Parameters
    ----------
    window : object
        Argument ``window``.
    product : object
        Argument ``product``.
    grade : object
        Argument ``grade``.
    region : object
        Argument ``region``.
    limit : object
        Argument ``limit``.
    icao : object
        Optional comma-separated ICAO list with ``*`` prefixes.
    q : object
        Optional free-text filter.

    Returns
    -------
    object
        Return value.
    """
    window_key = window.strip().lower()
    if window_key not in WINDOW_SECONDS:
        raise HTTPException(
            status_code=400,
            detail="Window must be 6h, 1d, 30d, or 90d",
        )
    try:
        region_key = normalize_wmo_region(region)
        icao_filter = parse_icao_filter(icao)
        query = normalize_query(q)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    # Without a region / station filter, keep the historical 500 cap.
    scoped = region_key is not None or icao_filter is not None or query is not None
    effective_limit = limit if scoped else min(limit, 500)
    payload = cast(
        dict[str, object],
        get_station_health_store().list_stations(
            window_key=window_key,
            product=product,
            grade=grade,
            region=region_key,
            limit=effective_limit,
            icao_filter=icao_filter,
            query=query,
        ),
    )
    stations_raw = payload.get("stations")
    stations: list[StationListItemModel] = []
    if isinstance(stations_raw, list):
        for item_raw in cast(list[object], stations_raw):
            if not isinstance(item_raw, dict):
                continue
            item = cast(dict[str, object], item_raw)
            stations.append(
                StationListItemModel(
                    icao=_as_str(item.get("icao")),
                    name=_as_optional_str(item.get("name")),
                    wmo_region=_as_str(item.get("wmo_region"), "unknown"),
                    overall_grade=_as_str(item.get("overall_grade")),
                    overall_score=_as_float(item.get("overall_score")),
                    products=_product_models(_products_from_raw(item.get("products"))),
                    maintenance_tag_counts=_count_map(item.get("maintenance_tag_counts")),
                    file_format_counts=_count_map(item.get("file_format_counts")),
                    issue_code_counts=_count_map(item.get("issue_code_counts")),
                    centennial_metrics=_centennial_models(item.get("centennial_metrics")),
                    tier1_dimensions=_tier1_models(item.get("tier1_dimensions")),
                    tier2_counts=_tier2_map(item.get("tier2_counts")),
                    grading_profile=_as_str(item.get("grading_profile"), "car-cmo-v1"),
                )
            )
    summary_candidate = payload.get("summary")
    summary_raw: dict[str, object] = (
        cast(dict[str, object], summary_candidate) if isinstance(summary_candidate, dict) else {}
    )
    grade_candidate = summary_raw.get("grade_counts")
    grade_counts: dict[str, int] = {}
    if isinstance(grade_candidate, dict):
        typed_grades = cast(dict[object, object], grade_candidate)
        grade_counts = {_as_str(key): _as_int(value) for key, value in typed_grades.items()}
    return StationHealthListResponse(
        window=_as_str(payload.get("window")),
        computed_at=_as_str(payload.get("computed_at")),
        stations=stations,
        summary=StationHealthSummaryModel(
            station_count=_as_int(summary_raw.get("station_count")),
            grade_counts=grade_counts,
        ),
    )


@router.get(
    "/station-health/{icao}",
    response_model=StationHealthDetailResponse,
    summary="Station health detail",
    responses={404: {"description": "Unknown station"}},
)
def get_station_health(icao: str) -> StationHealthDetailResponse:
    """
    Serve one station report card across windows and products.

    Parameters
    ----------
    icao : object
        Argument ``icao``.

    Returns
    -------
    object
        Return value.
    """
    detail_raw = get_station_health_store().get_station(icao)
    if detail_raw is None:
        raise HTTPException(status_code=404, detail="Unknown station")
    detail = cast(dict[str, object], detail_raw)
    windows_candidate = detail.get("windows")
    windows: dict[str, StationWindowModel] = {}
    if isinstance(windows_candidate, dict):
        for key, block in cast(dict[object, object], windows_candidate).items():
            if not isinstance(block, dict):
                continue
            typed_block = cast(dict[str, object], block)
            windows[_as_str(key)] = StationWindowModel(
                overall_grade=_as_str(typed_block.get("overall_grade")),
                overall_score=_as_float(typed_block.get("overall_score")),
                products=_product_models(_products_from_raw(typed_block.get("products"))),
                maintenance_tag_counts=_count_map(typed_block.get("maintenance_tag_counts")),
                file_format_counts=_count_map(typed_block.get("file_format_counts")),
                issue_code_counts=_count_map(typed_block.get("issue_code_counts")),
                centennial_metrics=_centennial_models(typed_block.get("centennial_metrics")),
                tier1_dimensions=_tier1_models(typed_block.get("tier1_dimensions")),
                tier2_counts=_tier2_map(typed_block.get("tier2_counts")),
                grading_profile=_as_str(typed_block.get("grading_profile"), "car-cmo-v1"),
            )
    return StationHealthDetailResponse(
        icao=_as_str(detail.get("icao")),
        name=_as_optional_str(detail.get("name")),
        wmo_region=_as_str(detail.get("wmo_region"), "unknown"),
        windows=windows,
        record_count=_as_int(detail.get("record_count")),
        maintenance_tag_counts=_count_map(detail.get("maintenance_tag_counts")),
        file_format_counts=_count_map(detail.get("file_format_counts")),
        issue_code_counts=_count_map(detail.get("issue_code_counts")),
        centennial_metrics=_centennial_models(detail.get("centennial_metrics")),
    )
