"""Compose provider snapshots for Live map station surfaces."""

from __future__ import annotations

from .awc_bulk_metar import bulk_flight_category, get_bulk_metar_map
from .awc_metar_taf import fetch_metar_json, fetch_taf_raw
from .awc_stations import get_stations, station_by_icao
from .ourairports_runways import get_runways_for_icao
from .registry_part_1 import (
    assemble_station_detail,
    attach_wind_components,
    detail_has_data,
    detail_values,
)


def providers_status() -> list[dict[str, object]]:
    """
    Public helper ``providers_status``.

    Returns
    -------
    object
        Return value.
    """
    from . import awc_bulk_metar, awc_metar_taf, awc_stations, ourairports_runways

    return [
        awc_bulk_metar.bulk_metar_status(),
        awc_stations.stations_status(),
        awc_metar_taf.api_status(),
        ourairports_runways.runways_status(),
    ]


async def station_detail(icao: str) -> dict[str, object] | None:
    """
    Station metadata, live METAR/TAF, runways, and derived values.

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
    code = icao.strip().upper()
    if len(code) != 4 or not code.isalnum():
        return None
    await get_stations()
    station = station_by_icao(code)
    metar = await fetch_metar_json(code)
    taf_text = await fetch_taf_raw(code) or ""
    runways = await get_runways_for_icao(code)
    bulk_cat = bulk_flight_category(code)
    if not detail_has_data(station, metar, taf_text, runways, bulk_cat):
        return None
    values = detail_values(metar, station, bulk_cat)
    attach_wind_components(values, runways)
    return assemble_station_detail(code, station, metar, taf_text, runways, values)


async def flight_categories_in_bbox(
    west: float,
    south: float,
    east: float,
    north: float,
) -> list[dict[str, object]]:
    """
    Bulk METAR flight categories filtered to a map box.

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
    rows = await get_bulk_metar_map()
    hits: list[dict[str, object]] = []
    for row in rows.values():
        if not (south <= row.latitude <= north):
            continue
        if west <= east:
            if not (west <= row.longitude <= east):
                continue
        elif not (row.longitude >= west or row.longitude <= east):
            continue
        hits.append(
            {
                "icao": row.icao,
                "flight_category": row.flight_category,
                "observation_time": row.observation_time,
                "latitude": row.latitude,
                "longitude": row.longitude,
            }
        )
    return hits
