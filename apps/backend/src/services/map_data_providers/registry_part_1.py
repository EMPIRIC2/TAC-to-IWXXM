"""Helpers for station detail assembly."""

from __future__ import annotations

from typing import Any, cast

from .metar_derived import _num, derived_from_awc_json, wind_components_kt
from .ourairports_runways import Runway
from .awc_stations import AwcStation


def runway_payload(runways: list[Runway]) -> list[dict[str, object]]:
    """Serialize runways for API responses."""
    payload: list[dict[str, object]] = []
    for rwy in runways:
        ends: list[dict[str, object]] = []
        for end in (rwy.low_end, rwy.high_end):
            if not end.ident:
                continue
            ends.append({"ident": end.ident, "heading_deg": end.heading_deg})
        payload.append({"length_ft": rwy.length_ft, "surface": rwy.surface, "ends": ends})
    return payload


def attach_wind_components(values: dict[str, dict[str, object]], runways: list[Runway]) -> None:
    """Add calculated crosswind/headwind rows when wind and runways exist."""
    wind_entry = values.get("wind")
    wind_val_obj: object = wind_entry.get("value") if isinstance(wind_entry, dict) else None
    if not isinstance(wind_val_obj, dict) or not runways:
        return
    wind_map = cast(dict[str, Any], wind_val_obj)
    wdir = _num(wind_map.get("direction_deg"))
    wspd = _num(wind_map.get("speed_kt"))
    if wdir is None or wspd is None:
        return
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


def detail_values(
    metar: dict[str, object] | None,
    station: AwcStation | None,
    bulk_cat: str | None,
) -> dict[str, dict[str, object]]:
    """Build derived value rows for a station detail payload."""
    values = derived_from_awc_json(
        metar or {},
        elevation_m=station.elevation_m if station else None,
    )
    if bulk_cat and "flight_category" not in values:
        values["flight_category"] = {"value": bulk_cat, "source": "observed"}
    return values


def detail_has_data(
    station: AwcStation | None,
    metar: dict[str, object] | None,
    taf: str,
    runways: list[Runway],
    bulk_cat: str | None,
) -> bool:
    """True when at least one detail section would be populated."""
    return not (station is None and metar is None and not taf and not runways and bulk_cat is None)


def assemble_station_detail(
    code: str,
    station: AwcStation | None,
    metar: dict[str, object] | None,
    taf: str,
    runways: list[Runway],
    values: dict[str, dict[str, object]],
) -> dict[str, object]:
    """Compose the station detail response body."""
    body: dict[str, object] = {
        "icao": code,
        "values": values,
        "runways": runway_payload(runways),
    }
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


__all__ = [
    "assemble_station_detail",
    "attach_wind_components",
    "detail_has_data",
    "detail_values",
    "runway_payload",
]
