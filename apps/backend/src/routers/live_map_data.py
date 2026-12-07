"""AWC map data provider routes ([Corpus: api] [Corpus: F37])."""

from __future__ import annotations

import re

from fastapi import APIRouter, HTTPException, Query, status

from src.services.map_data_providers.registry import (
    flight_categories_in_bbox,
    providers_status,
    station_detail,
)

router = APIRouter(prefix="/api/v1/live-map", tags=["Live map"])

_ICAO = re.compile(r"^[A-Za-z0-9]{4}$")


@router.get("/providers/status", summary="Map data provider cache status")
async def read_map_providers_status() -> dict[str, object]:
    """
    TTL ages and row counts for AWC and OurAirports caches.

    Returns
    -------
    object
        Return value.
    """
    return {"providers": providers_status()}


@router.get("/stations/search", summary="Search AWC stations by ICAO prefix or name")
async def search_map_stations(
    q: str = Query(..., min_length=2, max_length=64, description="ICAO prefix or site name fragment."),
    limit: int = Query(20, ge=1, le=50),
) -> dict[str, object]:
    """
    Search AWC station catalog by ICAO prefix or site name.

    Parameters
    ----------
    q : object
        Argument ``q``.
    limit : object
        Argument ``limit``.

    Returns
    -------
    object
        Return value.

    Returns
    -------
    object
        Return value.
    """
    from src.services.map_data_providers.awc_stations import get_stations, search_stations

    await get_stations()
    matches = search_stations(q, limit=limit)
    return {
        "query": q,
        "stations": [
            {
                "icao": s.icao,
                "name": s.name,
                "latitude": s.latitude,
                "longitude": s.longitude,
                "country": s.country,
            }
            for s in matches
        ],
    }


@router.get("/stations/{icao}", summary="Station METAR/TAF, runways, and derived values")
async def read_map_station(icao: str) -> dict[str, object]:
    """
    Return METAR/TAF, runways, and derived values for one ICAO.

    Parameters
    ----------
    icao : object
        Argument ``icao``.

    Returns
    -------
    object
        Return value.

    Returns
    -------
    object
        Return value.
    """
    if not _ICAO.match(icao):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="ICAO must be four characters.")
    detail = await station_detail(icao)
    if detail is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Station not found.")
    return detail


@router.get("/metar/flight-categories", summary="Bulk AWC flight categories in a map box")
async def read_flight_categories(
    west: float = Query(...),
    south: float = Query(...),
    east: float = Query(...),
    north: float = Query(...),
) -> dict[str, object]:
    """
    Return bulk AWC flight categories for stations inside the map box.

    Parameters
    ----------
    west : object
        Argument ``west``.
    south : object
        Argument ``south``.
    east : object
        Argument ``east``.
    north : object
        Argument ``north``.

    Returns
    -------
    object
        Return value.

    Returns
    -------
    object
        Return value.
    """
    south = min(90.0, max(-90.0, south))
    north = min(90.0, max(-90.0, north))
    if south >= north:
        raise HTTPException(status_code=400, detail="Invalid latitude bounds.")
    if west < -180 or east > 180 or (west < east and east - west >= 360):
        west, east = -180.0, 180.0
    elif west >= east:
        raise HTTPException(status_code=400, detail="Invalid longitude bounds.")
    places = await flight_categories_in_bbox(west, south, east, north)
    return {"places": places}
