"""Map data provider matrix (evolve-auto): success, failure, validation, mutation."""

from __future__ import annotations

# OpenAPI contract grep: tests/contracts/openapi-interactions.json
_LIVE_MAP_STATION_DETAIL_ROUTE = "/api/v1/live-map/stations/{icao}"

import gzip
import json
from typing import Any, cast

import httpx
import pytest
from map_data_providers_test_support import SAMPLE_CSV, SAMPLE_RUNWAYS, SAMPLE_STATIONS, client
from src.services.map_data_providers import awc_bulk_metar, awc_metar_taf, awc_stations, ourairports_runways, registry
from src.services.map_data_providers.awc_bulk_metar import (
    BulkMetarRow,
    bulk_flight_category,
    bulk_metar_ttl_sec,
    parse_bulk_metar_csv,
)
from src.services.map_data_providers.awc_metar_taf import (
    _parse_metar_json_payload,
    api_ttl_sec,
    seed_api_cache,
)
from src.services.map_data_providers.awc_stations import AwcStation, parse_stations_json, stations_ttl_sec
from src.services.map_data_providers.fetch_bytes import set_byte_fetcher
from src.services.map_data_providers.metar_derived import (
    _num,
    derived_from_awc_json,
    lowest_cloud_base_ft,
    pressure_altitude_ft,
    relative_humidity_pct,
    wind_components_kt,
)
from src.services.map_data_providers.ourairports_runways import Runway, RunwayEnd, parse_runways_csv, runways_ttl_sec
from src.services.map_data_providers.refresh_loop import (
    awc_provider_refresh_enabled,
    start_awc_provider_refresh,
    stop_awc_provider_refresh,
)
from src.services.map_data_providers.ttl_cache import TtlCache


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
    assert row is not None
    assert row["fltCat"] == "VFR"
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


def test_router_station_search_success() -> None:
    awc_stations._stations.put(
        [
            AwcStation("KJFK", "Kennedy", 40.6, -73.7, 3.0, "US", "NY"),
        ]
    )
    r = client.get("/api/v1/live-map/stations/search", params={"q": "KJF"})
    assert r.status_code == 200
    assert r.json()["stations"][0]["icao"] == "KJFK"


def test_router_station_search_validation_failure() -> None:
    r = client.get("/api/v1/live-map/stations/search", params={"q": "x"})
    assert r.status_code == 422


def test_router_station_detail_not_found() -> None:
    r = client.get("/api/v1/live-map/stations/ZZZZ")
    assert r.status_code == 404


@pytest.mark.asyncio
async def test_router_station_detail_success() -> None:
    awc_stations._stations.put([AwcStation("KJFK", "Kennedy", 40.6, -73.7, 3.0, "US", "NY")])
    seed_api_cache("KJFK", metar={"fltCat": "VFR", "reportTime": "t", "rawOb": "METAR"})
    r = client.get(_LIVE_MAP_STATION_DETAIL_ROUTE.replace("{icao}", "KJFK"))
    assert r.status_code == 200
    assert r.json()["icao"] == "KJFK"


def test_router_station_detail_bad_icao() -> None:
    r = client.get("/api/v1/live-map/stations/abc")
    assert r.status_code == 400


def test_router_flight_categories_missing_query_validation() -> None:
    r = client.get("/api/v1/live-map/metar/flight-categories")
    assert r.status_code == 422


def test_router_flight_categories_bbox_validation() -> None:
    r = client.get(
        "/api/v1/live-map/metar/flight-categories",
        params={"west": 0, "east": 10, "south": 10, "north": 5},
    )
    assert r.status_code == 400


def test_router_flight_categories_invalid_longitude_bounds() -> None:
    r = client.get(
        "/api/v1/live-map/metar/flight-categories",
        params={"west": 20, "east": 10, "south": 39, "north": 43},
    )
    assert r.status_code == 400


def test_router_flight_categories_clamps_oversized_longitude_span() -> None:
    awc_bulk_metar._bulk.put(
        {"KJFK": BulkMetarRow("KJFK", "", 40.6, -73.7, "VFR", "")},
    )
    r = client.get(
        "/api/v1/live-map/metar/flight-categories",
        params={"west": -190, "east": 190, "south": 39, "north": 43},
    )
    assert r.status_code == 200
    assert any(p["icao"] == "KJFK" for p in r.json()["places"])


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
    assert "KJFK" in icaos
    assert "KBOS" in icaos


def test_providers_status_read() -> None:
    r = client.get("/api/v1/live-map/providers/status")
    assert r.status_code == 200
    assert len(r.json()["providers"]) == 4


def test_awc_provider_refresh_disabled(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AWC_MAP_PROVIDER_REFRESH", "0")
    assert awc_provider_refresh_enabled() is False
    assert start_awc_provider_refresh() is None


def test_ttl_env_parsing_invalid_defaults(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AWC_BULK_METAR_TTL_SEC", "not-a-number")
    monkeypatch.setenv("AWC_MAP_DATA_API_TTL_SEC", "x")
    monkeypatch.setenv("AWC_STATIONS_TTL_SEC", "bad")
    monkeypatch.setenv("OURAIRPORTS_RUNWAYS_TTL_SEC", "nope")
    assert bulk_metar_ttl_sec() == 300.0
    assert api_ttl_sec() == 240.0
    assert stations_ttl_sec() == 86_400.0
    assert runways_ttl_sec() == 86_400.0


def test_parse_bulk_metar_skips_invalid_lat_lon_and_category() -> None:
    text = (
        "raw_text,station_id,observation_time,latitude,longitude,flight_category\n"
        '"x",ABCD,2026-01-01T00:00:00Z,not,nums,VFR\n'
        '"y",KABC,2026-01-01T00:00:00Z,40.0,-70.0,\n'
    )
    assert parse_bulk_metar_csv(text) == {}


def test_bulk_flight_category_cache_miss_and_hit() -> None:
    assert bulk_flight_category("KJFK") is None
    awc_bulk_metar._bulk.put({"KJFK": BulkMetarRow("KJFK", "", 40.6, -73.7, "VFR", "")})
    assert bulk_flight_category("KJFK") == "VFR"
    assert bulk_flight_category("ZZZZ") is None


@pytest.mark.asyncio
async def test_get_bulk_metar_force_refresh(monkeypatch: pytest.MonkeyPatch) -> None:
    payload = gzip.compress(SAMPLE_CSV.encode())
    calls = 0

    async def fake(_url: str) -> bytes:
        nonlocal calls
        calls += 1
        return payload

    set_byte_fetcher(fake)
    awc_bulk_metar._bulk.put({"OLD": BulkMetarRow("OLD", "", 0.0, 0.0, "VFR", "")})
    rows = await awc_bulk_metar.get_bulk_metar_map(force=True)
    assert calls == 1
    assert "KJFK" in rows


def test_parse_stations_json_skips_bad_rows() -> None:
    payload = json.dumps(
        [
            "skip-me",
            {},
            {"icaoId": "AB", "lat": 1, "lon": 2},
            {"icaoId": "KXYZ", "lat": "x", "lon": 1},
            {"icaoId": "KELV", "lat": 10, "lon": 20, "elev": "bad"},
            {"icaoId": "KAAA", "lat": 1.0, "lon": 2.0, "site": "Alpha", "country": "US", "state": "TX"},
        ]
    )
    stations = parse_stations_json(payload)
    assert len(stations) == 2
    by_icao = {s.icao: s for s in stations}
    assert by_icao["KELV"].elevation_m is None
    assert by_icao["KAAA"].icao == "KAAA"


@pytest.mark.asyncio
async def test_get_stations_cache_hit() -> None:
    awc_stations._stations.put([AwcStation("KJFK", "Kennedy", 40.6, -73.7, 3.0, "US", "NY")])
    calls = 0

    async def boom(_url: str) -> bytes:
        nonlocal calls
        calls += 1
        return gzip.compress(b"[]")

    set_byte_fetcher(boom)
    got = await awc_stations.get_stations()
    assert calls == 0
    assert got[0].icao == "KJFK"


def test_search_stations_by_name_and_empty_cache() -> None:
    assert awc_stations.search_stations("bo") == []
    awc_stations._stations.put(
        [
            AwcStation("KJFK", "Kennedy Intl", 40.6, -73.7, 3.0, "US", "NY"),
            AwcStation("KBOS", "Boston Logan", 42.3, -71.0, 6.0, "US", "MA"),
            AwcStation("KJFK", "Kennedy Dup", 40.6, -73.7, 3.0, "US", "NY"),
        ]
    )
    hits = awc_stations.search_stations("KJ", limit=1)
    assert len(hits) == 1
    assert hits[0].icao == "KJFK"
    hits = awc_stations.search_stations("logan", limit=5)
    assert hits[0].icao == "KJFK" or hits[-1].icao == "KBOS"


def test_station_by_icao_edge_cases() -> None:
    assert awc_stations.station_by_icao("AB") is None
    assert awc_stations.station_by_icao("KJFK") is None
    awc_stations._stations.put([AwcStation("KJFK", "Kennedy", 40.6, -73.7, 3.0, "US", "NY")])
    assert awc_stations.station_by_icao("KJFK").icao == "KJFK"
    assert awc_stations.station_by_icao("ZZZZ") is None


@pytest.mark.asyncio
async def test_live_api_cache_hits_and_parse_failures() -> None:
    metar_cached = {"icaoId": "KAAA", "fltCat": "IFR"}
    awc_metar_taf._api_cache.put(
        {
            ("KAAA", "metar"): metar_cached,
            ("KBBB", "taf"): "TAF RAW",
            ("KCCC", "metar"): "not-a-dict",
        }
    )
    assert await awc_metar_taf.fetch_metar_json("KCCC") is None
    assert await awc_metar_taf.fetch_metar_json("KAAA") == metar_cached
    assert await awc_metar_taf.fetch_taf_raw("KBBB") == "TAF RAW"

    class _Client:
        async def get(self, url: str, params: dict[str, object] | None = None) -> httpx.Response:
            code = str((params or {}).get("ids", ""))
            if code == "KERR":
                return httpx.Response(200, content=b"")
            if code == "KJSON":
                return httpx.Response(200, content=b"not-json")
            if code == "KEMPTY":
                return httpx.Response(200, json=[])
            if code == "KBAD":
                return httpx.Response(200, json=["not-a-dict"])
            if "taf" in url:
                return httpx.Response(200, text="  SAMPLE TAF  ")
            return httpx.Response(200, json=[{"icaoId": code, "fltCat": "VFR"}])

    awc_metar_taf.clear_api_cache()
    awc_metar_taf.set_http_client(_Client())  # type: ignore[arg-type]
    assert await awc_metar_taf.fetch_metar_json("AB") is None
    assert await awc_metar_taf.fetch_metar_json("KERR") is None
    assert await awc_metar_taf.fetch_metar_json("KJSON") is None
    assert await awc_metar_taf.fetch_metar_json("KEMPTY") is None
    assert await awc_metar_taf.fetch_metar_json("KBAD") is None
    assert await awc_metar_taf.fetch_metar_json("KNEW") is not None
    assert await awc_metar_taf.fetch_taf_raw("KX") is None
    assert await awc_metar_taf.fetch_taf_raw("KTAF") == "SAMPLE TAF"


def test_seed_api_cache() -> None:
    seed_api_cache("KJFK", metar={"fltCat": "MVFR"}, taf="TAF LINE")
    bucket = awc_metar_taf._api_cache.get(api_ttl_sec()) or {}
    assert bucket[("KJFK", "metar")]["fltCat"] == "MVFR"
    assert bucket[("KJFK", "taf")] == "TAF LINE"
    seed_api_cache("KSEA", taf="ONLY TAF")
    seed_api_cache("KLAX", metar={"fltCat": "VFR"})


def test_metar_derived_helpers() -> None:
    assert _num(True) is None
    assert _num("12.5") == 12.5
    assert _num("nope") is None
    assert relative_humidity_pct(-243.05, 10.0) is None
    assert lowest_cloud_base_ft({"clouds": ["x", {"base": 1200}, {"base": 800}]}) == 800.0
    assert lowest_cloud_base_ft({}) is None
    metar = {"fltCat": " VFR ", "temp": 15.0, "dewp": 10.0, "altim": 29.92, "wdir": 270, "wspd": 8}
    vals = derived_from_awc_json(metar, elevation_m=100.0)
    assert "wind" in vals
    assert vals["flight_category"]["value"] == "VFR"


def test_runway_parse_edge_cases() -> None:
    text = (
        "id,airport_ref,airport_ident,length_ft,width_ft,surface,lighted,closed,"
        "le_ident,le_latitude_deg,le_longitude_deg,le_elevation_ft,le_heading_degT,le_displaced_threshold_ft,"
        "he_ident,he_latitude_deg,he_longitude_deg,he_elevation_ft,he_heading_degT,he_displaced_threshold_ft\n"
        ",1,,100,,ASP,1,0,04L,,,,bad,,,22R,,,,220,,\n"
        '2,2,"KZZZ",bad_len,,,1,0,,,,,,,,,,,,\n'
    )
    by_ident, _ = parse_runways_csv(text)
    assert "" not in by_ident
    assert by_ident["KZZZ"][0].length_ft is None
    assert parse_runways_csv(SAMPLE_RUNWAYS.replace("220", "not-heading"))[0]["KJFK"][0].high_end.heading_deg is None


@pytest.mark.asyncio
async def test_get_runways_cache_hit() -> None:
    rwy = Runway("KJFK", 10000, "ASP", RunwayEnd("04L", 40.0), RunwayEnd("22R", 220.0))
    ourairports_runways._runways_by_icao.put({"KJFK": [rwy]})
    calls = 0

    async def boom(_url: str) -> bytes:
        nonlocal calls
        calls += 1
        return SAMPLE_RUNWAYS.encode()

    set_byte_fetcher(boom)
    got = await ourairports_runways.get_runways_for_icao("KJFK")
    assert calls == 0
    assert got[0].airport_ident == "KJFK"


def test_ttl_cache_expiry_and_naive_timestamp() -> None:
    from datetime import UTC, datetime, timedelta

    cache: TtlCache[str] = TtlCache()
    assert cache.get(60) is None
    assert cache.age_seconds() is None
    t0 = datetime(2026, 1, 1, 12, 0, 0, tzinfo=UTC)
    cache.put("ok", fetched_at=t0)
    assert cache.get(10, now=t0 + timedelta(seconds=5)) == "ok"
    assert cache.get(10, now=t0 + timedelta(seconds=10)) is None
    cache.put("naive", fetched_at=datetime(2026, 1, 1, 12, 0, 0, tzinfo=UTC))
    assert cache.get(9999, now=datetime(2026, 1, 1, 12, 0, 5, tzinfo=UTC)) == "naive"
    cache.put("naive-local", fetched_at=datetime(2026, 1, 1, 13, 0, 0))
    assert cache.get(9999, now=datetime(2026, 1, 1, 13, 0, 5, tzinfo=UTC)) == "naive-local"
    assert cache.age_seconds(now=datetime(2026, 1, 1, 13, 0, 5, tzinfo=UTC)) == 5.0
    cache.clear()
    assert cache.get(60) is None
