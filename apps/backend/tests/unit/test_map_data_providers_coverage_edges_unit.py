"""Additional map data provider coverage edges (file-budget split)."""

from __future__ import annotations

import gzip
from typing import Any, cast

import httpx
import pytest
from map_data_providers_test_support import SAMPLE_CSV, SAMPLE_RUNWAYS, SAMPLE_STATIONS
from src.services.map_data_providers import (
    awc_bulk_metar,
    awc_metar_taf,
    awc_stations,
    ourairports_runways,
    registry,
    registry_part_1,
)
from src.services.map_data_providers.awc_bulk_metar import BulkMetarRow, parse_bulk_metar_csv
from src.services.map_data_providers.awc_metar_taf import _parse_metar_json_payload, seed_api_cache
from src.services.map_data_providers.awc_stations import AwcStation, parse_stations_json
from src.services.map_data_providers.fetch_bytes import set_byte_fetcher
from src.services.map_data_providers.metar_derived import (
    derived_from_awc_json,
    lowest_cloud_base_ft,
    pressure_altitude_ft,
)
from src.services.map_data_providers.ourairports_runways import Runway, RunwayEnd, parse_runways_csv
from src.services.map_data_providers.refresh_loop import start_awc_provider_refresh, stop_awc_provider_refresh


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

    monkeypatch.setattr(registry_part_1, "derived_from_awc_json", _partial_wind)
    detail_partial = await registry.station_detail("KJFK")
    assert detail_partial is not None
    assert "wind_components_kt" not in cast(dict[str, object], detail_partial["values"])

    def _full_wind(_metar: dict[str, Any], *, elevation_m: float | None) -> dict[str, dict[str, object]]:
        _ = elevation_m
        return {"wind": {"value": {"direction_deg": 270, "speed_kt": 10}, "source": "observed"}}

    monkeypatch.setattr(registry_part_1, "derived_from_awc_json", _full_wind)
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
