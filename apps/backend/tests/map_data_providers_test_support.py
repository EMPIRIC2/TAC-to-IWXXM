"""Shared fixtures and sample payloads for map data provider unit tests."""

from __future__ import annotations

import gzip
import json

import httpx
import pytest
from fastapi.testclient import TestClient
from src.api import app
from src.services.map_data_providers import awc_bulk_metar, awc_metar_taf, awc_stations, ourairports_runways
from src.services.map_data_providers.fetch_bytes import set_byte_fetcher

client = TestClient(app)

SAMPLE_CSV = (
    "raw_text,station_id,observation_time,latitude,longitude,flight_category\n"
    '"METAR KJFK 000000Z AUTO",KJFK,2026-01-01T00:00:00Z,40.6,-73.7,VFR\n'
    '"METAR KBOS 000000Z AUTO",KBOS,2026-01-01T00:00:00Z,42.3,-71.0,MVFR\n'
)

SAMPLE_STATIONS = json.dumps(
    [
        {"icaoId": "KJFK", "site": "Kennedy", "lat": 40.6, "lon": -73.7, "elev": 3, "country": "US"},
        {"icaoId": "KBOS", "site": "Boston Logan", "lat": 42.3, "lon": -71.0, "elev": 6, "country": "US"},
    ]
)

SAMPLE_RUNWAYS = (
    "id,airport_ref,airport_ident,length_ft,width_ft,surface,lighted,closed,"
    "le_ident,le_latitude_deg,le_longitude_deg,le_elevation_ft,le_heading_degT,le_displaced_threshold_ft,"
    "he_ident,he_latitude_deg,he_longitude_deg,he_elevation_ft,he_heading_degT,he_displaced_threshold_ft\n"
    '1,1,"KJFK",10000,150,ASP,1,0,04L,,,,40,,,22R,,,,220,,\n'
)


class OfflineHttpClient:
    """Deterministic offline HTTP client for AWC JSON calls."""

    async def get(self, url: str, params: dict[str, object] | None = None) -> httpx.Response:
        return httpx.Response(404, text="offline")


async def offline_bytes(url: str) -> bytes:
    lower = url.lower()
    if "stations" in lower:
        return gzip.compress(SAMPLE_STATIONS.encode())
    if "metars" in lower or "cache.csv" in lower:
        return gzip.compress(SAMPLE_CSV.encode())
    return SAMPLE_RUNWAYS.encode()


def reset_provider_caches_enter() -> None:
    awc_bulk_metar.clear_bulk_metar_cache()
    awc_stations.clear_stations_cache()
    awc_metar_taf.clear_api_cache()
    ourairports_runways.clear_runways_cache()
    set_byte_fetcher(offline_bytes)
    awc_metar_taf.set_http_client(OfflineHttpClient())  # type: ignore[arg-type]


def reset_provider_caches_exit() -> None:
    awc_bulk_metar.clear_bulk_metar_cache()
    awc_stations.clear_stations_cache()
    awc_metar_taf.clear_api_cache()
    ourairports_runways.clear_runways_cache()
    set_byte_fetcher(None)
    awc_metar_taf.set_http_client(None)
