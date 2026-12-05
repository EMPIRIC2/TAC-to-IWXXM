"""Compose provider snapshots for Live map station surfaces."""

from __future__ import annotations

from typing import Any, cast

from .awc_bulk_metar import bulk_flight_category, get_bulk_metar_map
from .awc_metar_taf import fetch_metar_json, fetch_taf_raw
from .awc_stations import get_stations, station_by_icao
from .metar_derived import _num, derived_from_awc_json, wind_components_kt
from .ourairports_runways import get_runways_for_icao


def providers_status() -> list[dict[str, object]]:
    """Public helper ``providers_status``."""
    from . import awc_bulk_metar, awc_metar_taf, awc_stations, ourairports_runways

    return [
        awc_bulk_metar.bulk_metar_status(),
        awc_stations.stations_status(),
        awc_metar_taf.api_status(),
        ourairports_runways.runways_status(),
    ]


async def station_detail(icao: str) -> dict[str, object] | None:
    """Station metadata, live METAR/TAF, runways, and derived values."""
    code = icao.strip().upper()
    if len(code) != 4 or not code.isalnum():
        return None
    await get_stations()
    station = station_by_icao(code)
    metar = await fetch_metar_json(code)
    taf = await fetch_taf_raw(code)
    runways = await get_runways_for_icao(code)
    values = derived_from_awc_json(metar or {}, elevation_m=station.elevation_m if station else None)
    bulk_cat = bulk_flight_category(code)
    if bulk_cat and "flight_category" not in values:
        values["flight_category"] = {"value": bulk_cat, "source": "observed"}
    if station is None and metar is None and not taf and not runways and bulk_cat is None:
        return None
    runway_payload: list[dict[str, object]] = []
    for rwy in runways:
        ends: list[dict[str, object]] = []
        for end in (rwy.low_end, rwy.high_end):
            if not end.ident:
                continue
            ends.append({"ident": end.ident, "heading_deg": end.heading_deg})
        runway_payload.append(
            {
                "length_ft": rwy.length_ft,
                "surface": rwy.surface,
                "ends": ends,
            }
        )
    wind_entry = values.get("wind")
    wind_val_obj: object = wind_entry.get("value") if isinstance(wind_entry, dict) else None
    if isinstance(wind_val_obj, dict) and runways:
        wind_map = cast(dict[str, Any], wind_val_obj)
        wdir = _num(wind_map.get("direction_deg"))
        wspd = _num(wind_map.get("speed_kt"))
        if wdir is not None and wspd is not None:
            components: list[dict[str, object]] = []
            for rwy in runways:
                for end in (rwy.low_end, rwy.high_end):
                    if end.heading_deg is None or not end.ident:
                        continue
                    head, cross = wind_components_kt(wdir, wspd, end.heading_deg)
                    components.append(
                        {
                            "runway": end.ident,
                            "heading_deg": end.heading_deg,
                            "headwind_kt": round(head, 1),
                            "crosswind_kt": round(cross, 1),
                            "source": "calculated",
                        }
                    )
            if components:
                values["wind_components_kt"] = {"value": components, "source": "calculated"}

    body: dict[str, object] = {"icao": code, "values": values, "runways": runway_payload}
    if station is not None:
        body["station"] = {
            "name": station.name,
            "latitude": station.latitude,
            "longitude": station.longitude,
            "elevation_m": station.elevation_m,
            "country": station.country,
            "state": station.state,
        }
    if metar is not None:
        body["metar"] = {
            "report_time": metar.get("reportTime"),
            "raw_ob": metar.get("rawOb"),
            "flight_category": metar.get("fltCat"),
        }
    if taf:
        body["taf"] = {"raw": taf}
    return body


async def flight_categories_in_bbox(
    west: float,
    south: float,
    east: float,
    north: float,
) -> list[dict[str, object]]:
    """Bulk METAR flight categories filtered to a map box."""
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
