"""AWC stations.cache.json.gz for ICAO search and names."""

from __future__ import annotations

import gzip
import json
import os
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, cast

from .constants import AWC_STATIONS_GZ_URL, DEFAULT_STATIONS_TTL_SEC
from .fetch_bytes import fetch_bytes
from .ttl_cache import TtlCache


@dataclass(frozen=True)
class AwcStation:
    """
    One AWC station record with an ICAO id.

    Attributes
    ----------
    icao : object
        Field ``icao``.
    name : object
        Field ``name``.
    latitude : object
        Field ``latitude``.
    longitude : object
        Field ``longitude``.
    elevation_m : object
        Field ``elevation_m``.
    country : object
        Field ``country``.
    state : object
        Field ``state``.
    """

    icao: str
    name: str
    latitude: float
    longitude: float
    elevation_m: float | None
    country: str | None
    state: str | None


_stations: TtlCache[list[AwcStation]] = TtlCache()


def stations_ttl_sec() -> float:
    """
    Public helper ``stations_ttl_sec``.

    Returns
    -------
    object
        Return value.
    """
    raw = os.getenv("AWC_STATIONS_TTL_SEC", str(DEFAULT_STATIONS_TTL_SEC))
    try:
        return max(300.0, float(raw))
    except ValueError:
        return float(DEFAULT_STATIONS_TTL_SEC)


def parse_stations_json(text: str) -> list[AwcStation]:
    """
    Parse decompressed stations JSON.

    Parameters
    ----------
    text : object
        Argument ``text``.

    Returns
    -------
    object
        Return value.

    Returns
    -------
    object
        Return value.
    """
    payload = json.loads(text)
    if not isinstance(payload, list):
        return []
    stations: list[AwcStation] = []
    for raw_item in cast(list[object], payload):
        if not isinstance(raw_item, dict):
            continue
        item = cast(dict[str, Any], raw_item)
        icao_raw = item.get("icaoId")
        if not isinstance(icao_raw, str) or len(icao_raw.strip()) != 4:
            continue
        icao = icao_raw.strip().upper()
        lat_raw = item.get("lat")
        lon_raw = item.get("lon")
        if not isinstance(lat_raw, (int, float)) or not isinstance(lon_raw, (int, float)):
            continue
        lat = float(lat_raw)
        lon = float(lon_raw)
        elev: float | None
        elev_raw = item.get("elev")
        if elev_raw is None:
            elev = None
        else:
            try:
                elev = float(elev_raw)
            except (TypeError, ValueError):
                elev = None
        name = str(item.get("site") or icao)
        country_raw = item.get("country")
        state_raw = item.get("state")
        stations.append(
            AwcStation(
                icao=icao,
                name=name,
                latitude=lat,
                longitude=lon,
                elevation_m=elev,
                country=str(country_raw) if country_raw else None,
                state=str(state_raw) if state_raw else None,
            )
        )
    return stations


async def refresh_stations(*, url: str = AWC_STATIONS_GZ_URL) -> list[AwcStation]:
    """
    Public helper ``refresh_stations``.

    Parameters
    ----------
    url : object
        Argument ``url``.

    Returns
    -------
    object
        Return value.

    Returns
    -------
    object
        Return value.
    """
    payload = await fetch_bytes(url)
    text = gzip.decompress(payload).decode("utf-8", errors="replace")
    stations = parse_stations_json(text)
    _stations.put(stations, fetched_at=datetime.now(UTC))
    return stations


async def get_stations(*, force: bool = False) -> list[AwcStation]:
    """
    Public helper ``get_stations``.

    Parameters
    ----------
    force : object
        Argument ``force``.

    Returns
    -------
    object
        Return value.

    Returns
    -------
    object
        Return value.
    """
    ttl = stations_ttl_sec()
    if not force:
        cached = _stations.get(ttl)
        if cached is not None:
            return cached
    return await refresh_stations()


def search_stations(query: str, *, limit: int = 20) -> list[AwcStation]:
    """
    Prefix/name search over the cached station list.

    Parameters
    ----------
    query : object
        Argument ``query``.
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
    needle = query.strip().upper()
    if len(needle) < 2:
        return []
    cached = _stations.get(stations_ttl_sec())
    if cached is None:
        return []
    hits: list[AwcStation] = []
    for station in cached:
        if station.icao.startswith(needle):
            hits.append(station)
            if len(hits) >= limit:
                return hits
    lower = query.strip().casefold()
    for station in cached:
        if station in hits:
            continue
        if lower in station.name.casefold():
            hits.append(station)
            if len(hits) >= limit:
                break
    return hits


def station_by_icao(icao: str) -> AwcStation | None:
    """
    Public helper ``station_by_icao``.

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
    if len(code) != 4:
        return None
    cached = _stations.get(stations_ttl_sec())
    if cached is None:
        return None
    for station in cached:
        if station.icao == code:
            return station
    return None


def stations_status() -> dict[str, object]:
    """
    Public helper ``stations_status``.

    Returns
    -------
    object
        Return value.
    """
    cached = _stations.get(stations_ttl_sec())
    return {
        "provider": "awc_stations",
        "url": AWC_STATIONS_GZ_URL,
        "ttl_sec": stations_ttl_sec(),
        "age_sec": _stations.age_seconds(),
        "station_count": len(cached or []),
    }


def clear_stations_cache() -> None:
    """Public helper ``clear_stations_cache``."""
    _stations.clear()
