"""Map data provider matrix (evolve-auto): success, failure, validation, mutation."""

from __future__ import annotations

import gzip
import json
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from src.api import app
from src.services.map_data_providers import awc_bulk_metar, awc_metar_taf, awc_stations, ourairports_runways
from src.services.map_data_providers.awc_bulk_metar import BulkMetarRow, parse_bulk_metar_csv
from src.services.map_data_providers.awc_stations import AwcStation, parse_stations_json
from src.services.map_data_providers.fetch_bytes import set_byte_fetcher
from src.services.map_data_providers.metar_derived import derived_from_awc_json, wind_components_kt
from src.services.map_data_providers.ourairports_runways import parse_runways_csv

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


@pytest.fixture(autouse=True)
def _reset_provider_caches() -> None:
    awc_bulk_metar.clear_bulk_metar_cache()
    awc_stations.clear_stations_cache()
    awc_metar_taf.clear_api_cache()
    ourairports_runways.clear_runways_cache()
    set_byte_fetcher(None)
    awc_metar_taf.set_http_client(None)
    yield
    awc_bulk_metar.clear_bulk_metar_cache()
    awc_stations.clear_stations_cache()
    awc_metar_taf.clear_api_cache()
    ourairports_runways.clear_runways_cache()
    set_byte_fetcher(None)
    awc_metar_taf.set_http_client(None)


def test_parse_bulk_metar_csv_success() -> None:
    rows = parse_bulk_metar_csv(SAMPLE_CSV)
    assert rows["KJFK"].flight_category == "VFR"
    assert rows["KBOS"].latitude == pytest.approx(42.3)


def test_parse_bulk_metar_csv_validation_skips_bad_rows() -> None:
    rows = parse_bulk_metar_csv("raw_text,station_id,observation_time,latitude,longitude,flight_category\n,BAD,,,,\n")
    assert rows == {}


def test_bulk_refresh_mutation_and_cache_hit(monkeypatch: pytest.MonkeyPatch) -> None:
    payload = gzip.compress(SAMPLE_CSV.encode())
    calls = 0

    async def fake(_url: str) -> bytes:
        nonlocal calls
        calls += 1
        return payload

    set_byte_fetcher(fake)

    import asyncio

    asyncio.run(awc_bulk_metar.get_bulk_metar_map())
    assert calls == 1
    asyncio.run(awc_bulk_metar.get_bulk_metar_map())
    assert calls == 1


def test_stations_search_success_and_validation() -> None:
    awc_stations._stations.put(
        [
            AwcStation("KJFK", "Kennedy", 40.6, -73.7, 3.0, "US", "NY"),
            AwcStation("KBOS", "Boston Logan", 42.3, -71.0, 6.0, "US", "MA"),
        ]
    )
    hits = awc_stations.search_stations("KJF")
    assert [h.icao for h in hits] == ["KJFK"]
    assert awc_stations.search_stations("x") == []
    assert awc_stations.station_by_icao("NOPE") is None


def test_parse_stations_json_failure_shape() -> None:
    assert parse_stations_json("{}") == []


@pytest.mark.asyncio
async def test_live_api_success_and_failure() -> None:
    class _Client:
        async def get(self, url: str, params: dict[str, object] | None = None) -> httpx.Response:
            if "metar" in url:
                return httpx.Response(
                    200,
                    json=[{"icaoId": "KJFK", "fltCat": "VFR", "temp": 10, "dewp": 5, "altim": 30.0}],
                )
            return httpx.Response(404, text="missing")

    awc_metar_taf.set_http_client(_Client())  # type: ignore[arg-type]
    row = await awc_metar_taf.fetch_metar_json("KJFK")
    assert row is not None and row["fltCat"] == "VFR"
    assert await awc_metar_taf.fetch_metar_json("BAD") is None
    assert await awc_metar_taf.fetch_taf_raw("KJFK") is None


def test_derived_values_calculated() -> None:
    metar = {"fltCat": "MVFR", "temp": 20.0, "dewp": 10.0, "altim": 29.92, "elev": 0, "clouds": [{"base": 2500}]}
    values = derived_from_awc_json(metar, elevation_m=0)
    assert values["flight_category"]["source"] == "observed"
    assert values["relative_humidity_pct"]["source"] == "calculated"
    assert values["cloud_base_ft_agl"]["value"] == 2500


def test_wind_components() -> None:
    # West wind (270°) on a north runway (0°): headwind from the west.
    head, cross = wind_components_kt(270, 10, 0)
    assert cross == pytest.approx(0.0, abs=0.2)
    assert head == pytest.approx(-10.0, abs=0.2)


def test_runway_parse_success() -> None:
    by_ident, _ = parse_runways_csv(SAMPLE_RUNWAYS)
    assert "KJFK" in by_ident


def test_router_station_search_validation_failure() -> None:
    r = client.get("/api/v1/live-map/stations/search", params={"q": "x"})
    assert r.status_code == 422


def test_router_station_detail_not_found() -> None:
    r = client.get("/api/v1/live-map/stations/ZZZZ")
    assert r.status_code == 404


def test_router_station_detail_bad_icao() -> None:
    r = client.get("/api/v1/live-map/stations/abc")
    assert r.status_code == 400


def test_router_flight_categories_bbox_validation() -> None:
    r = client.get(
        "/api/v1/live-map/metar/flight-categories",
        params={"west": 0, "east": 10, "south": 10, "north": 5},
    )
    assert r.status_code == 400


@pytest.mark.asyncio
async def test_router_flight_categories_success() -> None:
    awc_bulk_metar._bulk.put(
        {
            "KJFK": BulkMetarRow("KJFK", "", 40.6, -73.7, "VFR", ""),
            "KBOS": BulkMetarRow("KBOS", "", 42.3, -71.0, "MVFR", ""),
        }
    )
    r = client.get(
        "/api/v1/live-map/metar/flight-categories",
        params={"west": -80, "east": -70, "south": 39, "north": 43},
    )
    assert r.status_code == 200
    places = r.json()["places"]
    icaos = {p["icao"] for p in places}
    assert "KJFK" in icaos and "KBOS" in icaos


def test_providers_status_read() -> None:
    r = client.get("/api/v1/live-map/providers/status")
    assert r.status_code == 200
    assert len(r.json()["providers"]) == 4
