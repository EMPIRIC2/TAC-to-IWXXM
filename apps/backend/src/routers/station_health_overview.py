"""Public Station health overview route (FR-090..FR-093).

Mount this router before ``station_health.router`` so ``overview`` is not
captured by ``/station-health/{icao}``. [Corpus: api] [Corpus: fr FR-090..FR-097]
"""

from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, Query

from src.schemas.station_health_overview import StationHealthOverviewResponse
from src.services.station_health_overview import OverviewQuery, PeriodError, build_overview, resolve_period
from src.services.station_health_overview_rows import ScopeFilter

router = APIRouter(prefix="/api/v1", tags=["Station health"])

_DAY = r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"


@router.get(
    "/station-health/overview",
    response_model=StationHealthOverviewResponse,
    summary="Station health overview with verdicts at the target",
    responses={400: {"description": "Custom period the store cannot aggregate, or a bad date range"}},
)
def get_station_health_overview(
    window: str = Query(default="30d", pattern=r"^(6h|1d|30d|90d)$", description="6h, 1d, 30d or 90d"),
    date_from: str | None = Query(default=None, alias="from", pattern=_DAY, description="Custom start, YYYY-MM-DD"),
    date_to: str | None = Query(default=None, alias="to", pattern=_DAY, description="Custom end (inclusive)"),
    icao_region: str | None = Query(default=None, pattern=r"^(CAR|NAM|SAM|EUR/NAT|AFI|MID|APAC|Other)$"),
    wmo_region: str | None = Query(default=None, pattern=r"^(I|II|III|IV|V|VI)$"),
    country: str | None = Query(default=None, min_length=1, max_length=80, pattern=r"^[A-Za-z0-9 .,'()\-]+$"),
    group: str | None = Query(default=None, pattern=r"^cmo$"),
    product: str | None = Query(default=None, pattern=r"^(metar|taf)$"),
    q: str | None = Query(default=None, max_length=32, pattern=r"^[A-Za-z0-9 .'\-]*$"),
    status: str = Query(default="all", pattern=r"^(all|ok|bad|rep|qual|conv)$"),
    limit: int = Query(default=5000, ge=1, le=5000),
) -> StationHealthOverviewResponse:
    """
    Serve every station with reports in the period, its nine metrics and verdicts.

    Parameters
    ----------
    window : str
        Window id (ignored when ``from`` and ``to`` are given).
    date_from : str | None
        Custom start day.
    date_to : str | None
        Custom end day (inclusive).
    icao_region : str | None
        ICAO region group filter.
    wmo_region : str | None
        WMO region filter.
    country : str | None
        Country filter.
    group : str | None
        ``cmo`` for CMO members only.
    product : str | None
        ``metar`` or ``taf``.
    q : str | None
        Text in ICAO, name or country.
    status : str
        Status filter.
    limit : int
        Maximum stations listed.

    Returns
    -------
    StationHealthOverviewResponse
        Overview payload.

    Raises
    ------
    HTTPException
        400 when the custom period is invalid or older than the store keeps.
    """
    now = datetime.now(UTC)
    try:
        period = resolve_period(window, date_from, date_to, now=now)
    except PeriodError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    query = OverviewQuery(
        period=period,
        scope=ScopeFilter(icao_region=icao_region, wmo_region=wmo_region, country=country, group=group, q=q),
        product=product,
        status=status,
        limit=limit,
    )
    return StationHealthOverviewResponse.model_validate(build_overview(query, now=now))
