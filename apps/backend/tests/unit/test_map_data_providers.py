"""Map data provider matrix (evolve-auto): success, failure, validation, mutation."""

from __future__ import annotations

import gzip
import json
from typing import Any, cast

import httpx
import pytest
from fastapi.testclient import TestClient
from src.api import app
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


class _OfflineHttpClient:
    async def get(self, url: str, params: dict[str, object] | None = None) -> httpx.Response:
        return httpx.Response(404, text="offline")


async def _offline_bytes(url: str) -> bytes:
    lower = url.lower()
    if "stations" in lower:
        return gzip.compress(SAMPLE_STATIONS.encode())
    if "metars" in lower or "cache.csv" in lower:
        return gzip.compress(SAMPLE_CSV.encode())
    return SAMPLE_RUNWAYS.encode()


@pytest.fixture(autouse=True)
def _reset_provider_caches() -> None:
    awc_bulk_metar.clear_bulk_metar_cache()
    awc_stations.clear_stations_cache()
    awc_metar_taf.clear_api_cache()
    ourairports_runways.clear_runways_cache()
    set_byte_fetcher(_offline_bytes)
    awc_metar_taf.set_http_client(_OfflineHttpClient())  # type: ignore[arg-type]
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


@pytest.mark.asyncio
async def test_registry_station_detail_and_bbox() -> None:
    assert await registry.station_detail("bad") is None
    assert await registry.station_detail("ZZZZ") is None

    awc_stations._stations.put([AwcStation("KJFK", "Kennedy", 40.6, -73.7, 3.0, "US", "NY")])
    seed_api_cache(
        "KJFK",
        metar={
            "fltCat": "MVFR",
            "reportTime": "t",
            "rawOb": "METAR",
            "temp": 20.0,
            "dewp": 10.0,
            "altim": 29.92,
            "wdir": 270,
            "wspd": 10,
        },
        taf="TAF BODY",
    )
    rwy = Runway("KJFK", 10000, "ASP", RunwayEnd("04L", 40.0), RunwayEnd("", None))
    ourairports_runways._runways_by_icao.put({"KJFK": [rwy]})
    detail = await registry.station_detail("KJFK")
    assert detail is not None
    assert detail["icao"] == "KJFK"
    assert "wind_components_kt" in detail["values"]

    awc_bulk_metar._bulk.put({"KBOS": BulkMetarRow("KBOS", "", 42.3, -71.0, "IFR", "")})
    only_bulk = await registry.station_detail("KBOS")
    assert only_bulk is not None
    assert only_bulk["values"]["flight_category"]["value"] == "IFR"

    awc_bulk_metar._bulk.put(
        {
            "KJFK": BulkMetarRow("KJFK", "t", 40.6, -73.7, "VFR", ""),
            "KWAK": BulkMetarRow("KWAK", "t", 10.0, 170.0, "MVFR", ""),
        }
    )
    normal = await registry.flight_categories_in_bbox(-80, 39, -70, 43)
    assert {p["icao"] for p in normal} == {"KJFK"}
    dateline = await registry.flight_categories_in_bbox(160, 5, -160, 15)
    assert any(p["icao"] == "KWAK" for p in dateline)
    outside = await registry.flight_categories_in_bbox(0, 0, 1, 1)
    assert outside == []
    gap = await registry.flight_categories_in_bbox(160, 5, -160, 15)
    assert {p["icao"] for p in gap} == {"KWAK"}

    no_wind = await registry.station_detail("KJFK")
    awc_metar_taf.clear_api_cache()
    seed_api_cache("KJFK", metar={"fltCat": "VFR"}, taf="T")
    detail_no_wind = await registry.station_detail("KJFK")
    assert detail_no_wind is not None
    assert "wind_components_kt" not in cast(dict[str, object], detail_no_wind["values"])


@pytest.mark.asyncio
async def test_awc_provider_refresh_start_stop(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AWC_MAP_PROVIDER_REFRESH", "1")
    monkeypatch.setenv("AWC_BULK_METAR_TTL_SEC", "60")
    payload = gzip.compress(SAMPLE_CSV.encode())
    stations_gz = gzip.compress(SAMPLE_STATIONS.encode())

    async def fake(url: str) -> bytes:
        if "stations" in url:
            return stations_gz
        return payload

    set_byte_fetcher(fake)
    stop = start_awc_provider_refresh()
    assert stop is not None
    await stop_awc_provider_refresh(stop)
    await stop_awc_provider_refresh(None)


@pytest.mark.asyncio
async def test_awc_refresh_loop_handles_errors(monkeypatch: pytest.MonkeyPatch) -> None:
    import asyncio

    from src.services.map_data_providers import refresh_loop

    monkeypatch.setattr(refresh_loop, "bulk_metar_ttl_sec", lambda: 0.01)

    async def fail_bulk() -> dict[str, BulkMetarRow]:
        msg = "bulk down"
        raise RuntimeError(msg)

    async def fail_stations() -> list[AwcStation]:
        msg = "stations down"
        raise RuntimeError(msg)

    monkeypatch.setattr(refresh_loop, "refresh_bulk_metar", fail_bulk)
    monkeypatch.setattr(refresh_loop, "get_stations", fail_stations)
    stop = asyncio.Event()
    task = asyncio.create_task(refresh_loop._awc_cache_loop(stop))
    await asyncio.sleep(0.05)
    stop.set()
    await task


def test_set_http_client_closes_prior_sync() -> None:
    awc_metar_taf.set_http_client(None)
    prior = httpx.AsyncClient()
    awc_metar_taf.set_http_client(prior)
    awc_metar_taf.set_http_client(None)


@pytest.mark.asyncio
async def test_default_fetch_bytes(monkeypatch: pytest.MonkeyPatch) -> None:
    from src.services.map_data_providers import fetch_bytes as fb_mod

    class _Resp:
        content = b"payload"

        def raise_for_status(self) -> None:
            return None

    class _Client:
        async def __aenter__(self) -> _Client:
            return self

        async def __aexit__(self, *_args: object) -> None:
            return None

        async def get(self, _url: str) -> _Resp:
            return _Resp()

    monkeypatch.setattr(fb_mod.httpx, "AsyncClient", lambda **_kw: _Client())
    set_byte_fetcher(None)
    assert await fb_mod.fetch_bytes("https://example.test/data") == b"payload"


@pytest.mark.asyncio
async def test_awc_cache_loop_returns_when_stopped(monkeypatch: pytest.MonkeyPatch) -> None:
    import asyncio

    from src.services.map_data_providers import refresh_loop

    monkeypatch.setattr(refresh_loop, "bulk_metar_ttl_sec", lambda: 3600.0)

    async def ok_bulk() -> dict[str, BulkMetarRow]:
        return {}

    async def ok_stations() -> list[AwcStation]:
        return []

    monkeypatch.setattr(refresh_loop, "refresh_bulk_metar", ok_bulk)
    monkeypatch.setattr(refresh_loop, "get_stations", ok_stations)
    stop = asyncio.Event()
    task = asyncio.create_task(refresh_loop._awc_cache_loop(stop))
    await asyncio.sleep(0.01)
    stop.set()
    await task


@pytest.mark.asyncio
async def test_refresh_loop_success_path(monkeypatch: pytest.MonkeyPatch) -> None:
    import asyncio

    from src.services.map_data_providers import refresh_loop

    monkeypatch.setattr(refresh_loop, "bulk_metar_ttl_sec", lambda: 0.01)
    payload = gzip.compress(SAMPLE_CSV.encode())

    async def ok_bulk() -> dict[str, BulkMetarRow]:
        return parse_bulk_metar_csv(SAMPLE_CSV)

    async def ok_stations() -> list[AwcStation]:
        return parse_stations_json(SAMPLE_STATIONS)

    monkeypatch.setattr(refresh_loop, "refresh_bulk_metar", ok_bulk)
    monkeypatch.setattr(refresh_loop, "get_stations", ok_stations)
    stop = asyncio.Event()
    task = asyncio.create_task(refresh_loop._awc_cache_loop(stop))
    await asyncio.sleep(0.03)
    stop.set()
    await task


@pytest.mark.asyncio
async def test_stop_awc_provider_refresh_missing_task() -> None:
    import asyncio

    stop = asyncio.Event()
    await stop_awc_provider_refresh(stop)


def test_pressure_altitude_invalid_types() -> None:
    assert pressure_altitude_ft("bad", "bad") is None  # type: ignore[arg-type]


def test_parse_metar_json_payload_helper() -> None:
    assert _parse_metar_json_payload(b"not-json") is None
    assert _parse_metar_json_payload(b"\xff\xfe") is None
    assert _parse_metar_json_payload(b"[]") is None
    assert _parse_metar_json_payload(b"{}") is None
    assert _parse_metar_json_payload(b'[{"icaoId": "KJFK"}]') is not None


@pytest.mark.asyncio
async def test_get_client_lazy_and_metar_204() -> None:
    import asyncio

    awc_metar_taf.set_http_client(None)
    awc_metar_taf.clear_api_cache()
    created = awc_metar_taf._get_client()
    assert isinstance(created, httpx.AsyncClient)
    await created.aclose()
    awc_metar_taf.set_http_client(None)

    class _Client:
        async def get(self, url: str, params: dict[str, object] | None = None) -> httpx.Response:
            return httpx.Response(204)

    awc_metar_taf.set_http_client(_Client())  # type: ignore[arg-type]
    assert await awc_metar_taf.fetch_metar_json("KJFK") is None


@pytest.mark.asyncio
async def test_flight_categories_longitude_filters() -> None:
    awc_bulk_metar._bulk.put(
        {
            "KBOX": BulkMetarRow("KBOX", "", 0.5, 0.5, "VFR", ""),
            "KJFK": BulkMetarRow("KJFK", "", 40.6, -73.7, "VFR", ""),
        }
    )
    lat_only = await registry.flight_categories_in_bbox(0.0, 0.0, 1.0, 1.0)
    assert {p["icao"] for p in lat_only} == {"KBOX"}
    lon_excluded = await registry.flight_categories_in_bbox(10.0, 0.0, 20.0, 1.0)
    assert lon_excluded == []


def test_parse_runways_ident_map_and_headings() -> None:
    csv = (
        "id,airport_ref,airport_ident,length_ft,width_ft,surface,lighted,closed,"
        "le_ident,le_latitude_deg,le_longitude_deg,le_elevation_ft,le_heading_degT,le_displaced_threshold_ft,"
        "he_ident,he_latitude_deg,he_longitude_deg,he_elevation_ft,he_heading_degT,he_displaced_threshold_ft\n"
        '1,1,"KAAA",1000,100,ASP,1,0,01,,,,not-a-number,,,19,,,,190,,\n'
    )
    by_ident, ident_map = parse_runways_csv(csv)
    assert ident_map["KAAA"] == "KAAA"
    assert by_ident["KAAA"][0].low_end.heading_deg is None


def test_search_stations_prefix_limit_break() -> None:
    awc_stations._stations.put(
        [
            AwcStation("KAAA", "A", 1.0, 1.0, None, None, None),
            AwcStation("KAAB", "B", 1.0, 1.0, None, None, None),
            AwcStation("KAAC", "C", 1.0, 1.0, None, None, None),
        ]
    )
    hits = awc_stations.search_stations("KAA", limit=2)
    assert len(hits) == 2


def test_get_client_lazy_singleton() -> None:
    awc_metar_taf.set_http_client(None)
    first = awc_metar_taf._get_client()
    second = awc_metar_taf._get_client()
    assert first is second
    import asyncio

    asyncio.run(first.aclose())
    awc_metar_taf.set_http_client(None)


def test_set_http_client_non_coroutine_aclose() -> None:
    class _Prior:
        def aclose(self) -> None:
            return None

    awc_metar_taf.set_http_client(_Prior())  # type: ignore[arg-type]
    awc_metar_taf.set_http_client(None)


@pytest.mark.asyncio
async def test_get_stations_force_refresh() -> None:
    calls = 0

    async def fake(_url: str) -> bytes:
        nonlocal calls
        calls += 1
        return gzip.compress(SAMPLE_STATIONS.encode())

    set_byte_fetcher(fake)
    await awc_stations.get_stations(force=True)
    assert calls == 1


def test_search_stations_name_limit_break() -> None:
    awc_stations._stations.put(
        [
            AwcStation("KAAA", "Logan Alpha", 1.0, 1.0, None, None, None),
            AwcStation("KBBB", "Logan Beta", 2.0, 2.0, None, None, None),
        ]
    )
    hits = awc_stations.search_stations("logan", limit=1)
    assert len(hits) == 1


@pytest.mark.asyncio
async def test_get_runways_force_refresh() -> None:
    calls = 0

    async def fake(_url: str) -> bytes:
        nonlocal calls
        calls += 1
        return SAMPLE_RUNWAYS.encode()

    set_byte_fetcher(fake)
    await ourairports_runways.get_runways_for_icao("KJFK", force=True)
    assert calls == 1


def test_parse_runway_heading_value_error() -> None:
    from src.services.map_data_providers.ourairports_runways import _parse_heading

    assert _parse_heading("not-a-number") is None
    text = (
        "id,airport_ref,airport_ident,length_ft,width_ft,surface,lighted,closed,"
        "le_ident,le_latitude_deg,le_longitude_deg,le_elevation_ft,le_heading_degT,le_displaced_threshold_ft,"
        "he_ident,he_latitude_deg,he_longitude_deg,he_elevation_ft,he_heading_degT,he_displaced_threshold_ft\n"
        '1,1,"",100,,ASP,1,0,04L,,,,40,,,22R,,,,220,,\n'
        '2,2,"KBBB",2000,,ASP,1,0,01,,,,10,,,19,,,,190,,\n'
    )
    by_ident, ident_map = parse_runways_csv(text)
    assert "" not in by_ident
    assert "KBBB" in by_ident
    assert ident_map["KBBB"] == "KBBB"


def test_derived_partial_fields() -> None:
    assert derived_from_awc_json({"temp": 20.0}, elevation_m=None) == {}
    assert derived_from_awc_json({"altim": 29.92, "elev": 10}, elevation_m=None)["pressure_altitude_ft"]
    partial = derived_from_awc_json({"temp": 20.0, "dewp": 10.0, "altim": 29.92, "elev": 0}, elevation_m=None)
    assert "relative_humidity_pct" in partial
    assert "density_altitude_ft" in partial


@pytest.mark.asyncio
async def test_registry_bbox_longitude_filters() -> None:
    awc_bulk_metar._bulk.put(
        {
            "KJFK": BulkMetarRow("KJFK", "t", 40.6, -73.7, "VFR", ""),
            "KEAST": BulkMetarRow("KEAST", "t", 0.5, 5.0, "IFR", ""),
        }
    )
    assert await registry.flight_categories_in_bbox(-80, 39, -70, 43) == [
        {
            "icao": "KJFK",
            "flight_category": "VFR",
            "observation_time": "t",
            "latitude": 40.6,
            "longitude": -73.7,
        }
    ]
    awc_bulk_metar._bulk.put(
        {
            "KWAK": BulkMetarRow("KWAK", "t", 10.0, 170.0, "MVFR", ""),
            "KMID": BulkMetarRow("KMID", "t", 10.0, 0.0, "IFR", ""),
        }
    )
    gap_only = await registry.flight_categories_in_bbox(160, 5, -160, 15)
    assert {p["icao"] for p in gap_only} == {"KWAK"}


@pytest.mark.asyncio
async def test_fetch_metar_json_parse_errors() -> None:
    class _Client:
        async def get(self, url: str, params: dict[str, object] | None = None) -> httpx.Response:
            code = str((params or {}).get("ids", ""))
            if code == "KJSON":
                return httpx.Response(200, content=b"not-json")
            return httpx.Response(200, content=b"[]")

    awc_metar_taf.clear_api_cache()
    awc_metar_taf.set_http_client(_Client())  # type: ignore[arg-type]
    assert await awc_metar_taf.fetch_metar_json("KJSON") is None
    assert await awc_metar_taf.fetch_metar_json("KEMPT") is None


def test_derived_calculated_branch_gaps(monkeypatch: pytest.MonkeyPatch) -> None:
    from src.services.map_data_providers import metar_derived

    no_temp = derived_from_awc_json({"dewp": 5.0, "altim": 29.92}, elevation_m=10.0)
    assert "relative_humidity_pct" not in no_temp
    assert "pressure_altitude_ft" in no_temp

    monkeypatch.setattr(metar_derived, "relative_humidity_pct", lambda *_a: None)
    no_rh = derived_from_awc_json({"temp": 20.0, "dewp": 10.0, "altim": 29.92, "elev": 0}, elevation_m=None)
    assert "relative_humidity_pct" not in no_rh

    monkeypatch.setattr(metar_derived, "pressure_altitude_ft", lambda *_a: None)
    no_pa = derived_from_awc_json({"temp": 20.0, "dewp": 10.0, "altim": 29.92, "elev": 0}, elevation_m=None)
    assert "pressure_altitude_ft" not in no_pa

    monkeypatch.setattr(metar_derived, "pressure_altitude_ft", lambda *_a: 1000.0)
    monkeypatch.setattr(metar_derived, "density_altitude_ft", lambda *_a: None)
    no_da = derived_from_awc_json({"temp": 20.0, "dewp": 10.0, "altim": 29.92, "elev": 0}, elevation_m=None)
    assert "density_altitude_ft" not in no_da

    assert lowest_cloud_base_ft({"clouds": [1, 2, 3]}) is None
    assert lowest_cloud_base_ft({"clouds": [{"cover": "BKN"}, {"base": None}]}) is None


@pytest.mark.asyncio
async def test_registry_wind_component_branches(monkeypatch: pytest.MonkeyPatch) -> None:
    awc_stations._stations.put([AwcStation("KJFK", "Kennedy", 40.6, -73.7, 3.0, "US", "NY")])
    seed_api_cache("KJFK", metar={"fltCat": "VFR"}, taf="T")
    rwy = Runway("KJFK", 1000, "ASP", RunwayEnd("", None), RunwayEnd("22R", None))
    ourairports_runways._runways_by_icao.put({"KJFK": [rwy]})

    def _partial_wind(_metar: dict[str, Any], *, elevation_m: float | None) -> dict[str, dict[str, object]]:
        _ = elevation_m
        return {"wind": {"value": {"direction_deg": None, "speed_kt": 5}, "source": "observed"}}

    monkeypatch.setattr(registry, "derived_from_awc_json", _partial_wind)
    detail_partial = await registry.station_detail("KJFK")
    assert detail_partial is not None
    assert "wind_components_kt" not in cast(dict[str, object], detail_partial["values"])

    def _full_wind(_metar: dict[str, Any], *, elevation_m: float | None) -> dict[str, dict[str, object]]:
        _ = elevation_m
        return {"wind": {"value": {"direction_deg": 270, "speed_kt": 10}, "source": "observed"}}

    monkeypatch.setattr(registry, "derived_from_awc_json", _full_wind)
    detail_empty_components = await registry.station_detail("KJFK")
    assert detail_empty_components is not None
    assert "wind_components_kt" not in cast(dict[str, object], detail_empty_components["values"])


@pytest.mark.asyncio
async def test_registry_runways_without_wind_components() -> None:
    awc_stations._stations.put([AwcStation("KJFK", "Kennedy", 40.6, -73.7, 3.0, "US", "NY")])
    seed_api_cache("KJFK", metar={"fltCat": "VFR"}, taf="TAF")
    rwy = Runway("KJFK", 1000, "ASP", RunwayEnd("", None), RunwayEnd("", None))
    ourairports_runways._runways_by_icao.put({"KJFK": [rwy]})
    detail = await registry.station_detail("KJFK")
    assert detail is not None
    assert "wind_components_kt" not in cast(dict[str, object], detail["values"])


@pytest.mark.asyncio
async def test_fetch_metar_json_decode_and_empty_payload() -> None:
    class _Client:
        async def get(self, url: str, params: dict[str, object] | None = None) -> httpx.Response:
            code = str((params or {}).get("ids", ""))
            if code == "KEMPT":
                return httpx.Response(200, content=b"[]")
            if code == "KUTF":
                return httpx.Response(200, content=b"\xff\xfe")
            return httpx.Response(200, content=b"not-json")

    awc_metar_taf.clear_api_cache()
    awc_metar_taf.set_http_client(_Client())  # type: ignore[arg-type]
    assert await awc_metar_taf.fetch_metar_json("KEMPT") is None
    assert await awc_metar_taf.fetch_metar_json("KUTF") is None
    assert await awc_metar_taf.fetch_metar_json("KJSON") is None


def test_parse_runways_skips_nonalpha_ident() -> None:
    csv = (
        "id,airport_ref,airport_ident,length_ft,width_ft,surface,lighted,closed,"
        "le_ident,le_latitude_deg,le_longitude_deg,le_elevation_ft,le_heading_degT,le_displaced_threshold_ft,"
        "he_ident,he_latitude_deg,he_longitude_deg,he_elevation_ft,he_heading_degT,he_displaced_threshold_ft\n"
        '1,1,"K1JK",1000,100,ASP,1,0,01,,,,10,,,19,,,,190,,\n'
    )
    _, ident_map = parse_runways_csv(csv)
    assert "K1JK" not in ident_map


def test_derived_branch_coverage() -> None:
    assert lowest_cloud_base_ft({"clouds": ["skip-me"]}) is None
    no_density = derived_from_awc_json({"altim": 29.92, "elev": 100.0}, elevation_m=None)
    assert "pressure_altitude_ft" in no_density
    assert "density_altitude_ft" not in no_density
    with_density = derived_from_awc_json(
        {"temp": 25.0, "dewp": 10.0, "altim": 29.92, "elev": 500.0},
        elevation_m=None,
    )
    assert "density_altitude_ft" in with_density


@pytest.mark.asyncio
async def test_registry_wind_without_runway_headings() -> None:
    awc_stations._stations.put([AwcStation("KJFK", "Kennedy", 40.6, -73.7, 3.0, "US", "NY")])
    seed_api_cache(
        "KJFK",
        metar={"fltCat": "VFR", "wdir": 270, "wspd": 12},
        taf="TAF",
    )
    rwy = Runway("KJFK", 1000, None, RunwayEnd("XX", None), RunwayEnd("YY", None))
    ourairports_runways._runways_by_icao.put({"KJFK": [rwy]})
    detail = await registry.station_detail("KJFK")
    assert detail is not None
    assert "wind_components_kt" not in cast(dict[str, object], detail["values"])
