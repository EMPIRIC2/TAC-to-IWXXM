"""AWC bulk METAR provider for the Live map (F37)."""

from __future__ import annotations

import asyncio
import gzip
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta

import pytest
from src.services.map_data_providers import awc_bulk_metar, refresh_loop
from src.services.map_data_providers import fetch_bytes as fb_mod
from src.services.map_data_providers.awc_bulk_metar import (
    BulkMetarRow,
    bulk_flight_category,
    bulk_metar_ttl_sec,
    clear_bulk_metar_cache,
    parse_bulk_metar_csv,
)
from src.services.map_data_providers.fetch_bytes import set_byte_fetcher
from src.services.map_data_providers.refresh_loop import (
    awc_provider_refresh_enabled,
    start_awc_provider_refresh,
    stop_awc_provider_refresh,
)
from src.services.map_data_providers.ttl_cache import TtlCache

HEADER = "raw_text,station_id,observation_time,latitude,longitude,flight_category\n"
SAMPLE_CSV = (
    HEADER + '"METAR KJFK 000000Z AUTO",KJFK,2026-01-01T00:00:00Z,40.6,-73.7,VFR\n'
    '"METAR KBOS 000000Z AUTO",KBOS,2026-01-01T00:00:00Z,42.3,-71.0,MVFR\n'
)


async def _sample_bytes(_url: str) -> bytes:
    return gzip.compress(SAMPLE_CSV.encode())


@pytest.fixture(autouse=True)
def _reset_provider() -> Iterator[None]:
    clear_bulk_metar_cache()
    set_byte_fetcher(_sample_bytes)
    yield
    clear_bulk_metar_cache()
    set_byte_fetcher(None)


def test_parse_bulk_metar_csv_success() -> None:
    rows = parse_bulk_metar_csv(SAMPLE_CSV)
    assert rows["KJFK"].flight_category == "VFR"
    assert rows["KBOS"].latitude == pytest.approx(42.3)


@pytest.mark.parametrize(
    "row",
    [
        ",BAD,,,,\n",
        '"x",ABCD,2026-01-01T00:00:00Z,not,nums,VFR\n',
        '"y",KABC,2026-01-01T00:00:00Z,40.0,-70.0,\n',
    ],
)
def test_parse_bulk_metar_csv_skips_bad_rows(row: str) -> None:
    assert parse_bulk_metar_csv(HEADER + row) == {}


def test_bulk_flight_category_cache_miss_and_hit() -> None:
    assert bulk_flight_category("KJFK") is None
    awc_bulk_metar._bulk.put({"KJFK": BulkMetarRow("KJFK", "", 40.6, -73.7, "VFR", "")})
    assert bulk_flight_category("kjfk") == "VFR"
    assert bulk_flight_category("ZZZZ") is None


@pytest.mark.asyncio
async def test_refresh_replaces_the_cached_rows() -> None:
    awc_bulk_metar._bulk.put({"OLD1": BulkMetarRow("OLD1", "", 0.0, 0.0, "VFR", "")})
    await awc_bulk_metar.refresh_bulk_metar()
    assert bulk_flight_category("OLD1") is None
    assert bulk_flight_category("KBOS") == "MVFR"


def test_bulk_ttl_env_parsing(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AWC_BULK_METAR_TTL_SEC", "not-a-number")
    assert bulk_metar_ttl_sec() == 300.0
    monkeypatch.setenv("AWC_BULK_METAR_TTL_SEC", "5")
    assert bulk_metar_ttl_sec() == 60.0


def test_ttl_cache_expiry_and_naive_timestamp() -> None:
    cache: TtlCache[str] = TtlCache()
    assert cache.get(60) is None
    t0 = datetime(2026, 1, 1, 12, 0, 0, tzinfo=UTC)
    cache.put("ok", fetched_at=t0)
    assert cache.get(10, now=t0 + timedelta(seconds=5)) == "ok"
    assert cache.get(10, now=t0 + timedelta(seconds=10)) is None
    cache.put("naive", fetched_at=datetime(2026, 1, 1, 13, 0, 0))
    assert cache.get(9999, now=datetime(2026, 1, 1, 13, 0, 5, tzinfo=UTC)) == "naive"
    cache.clear()
    assert cache.get(60) is None


@pytest.mark.asyncio
async def test_default_fetch_bytes(monkeypatch: pytest.MonkeyPatch) -> None:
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
async def test_refresh_disabled_starts_nothing(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AWC_MAP_PROVIDER_REFRESH", "0")
    assert awc_provider_refresh_enabled() is False
    assert start_awc_provider_refresh() is None
    await stop_awc_provider_refresh(None)


@pytest.mark.asyncio
async def test_refresh_loop_fills_the_cache_and_stops(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AWC_MAP_PROVIDER_REFRESH", "1")
    refreshed = asyncio.Event()

    async def refresh() -> dict[str, BulkMetarRow]:
        rows = await awc_bulk_metar.refresh_bulk_metar()
        refreshed.set()
        return rows

    monkeypatch.setattr(refresh_loop, "refresh_bulk_metar", refresh)
    stop = start_awc_provider_refresh()
    assert stop is not None
    async with asyncio.timeout(5):
        await refreshed.wait()
    assert bulk_flight_category("KJFK") == "VFR"
    await stop_awc_provider_refresh(stop)
    await stop_awc_provider_refresh(stop)


@pytest.mark.asyncio
async def test_refresh_loop_keeps_running_after_errors(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(refresh_loop, "bulk_metar_ttl_sec", lambda: 0.001)
    calls = 0
    stop = asyncio.Event()

    async def fail_bulk() -> dict[str, BulkMetarRow]:
        nonlocal calls
        calls += 1
        if calls == 3:
            stop.set()
        raise RuntimeError("bulk down")

    monkeypatch.setattr(refresh_loop, "refresh_bulk_metar", fail_bulk)
    async with asyncio.timeout(5):
        await refresh_loop._awc_cache_loop(stop)
    assert calls == 3


@pytest.mark.asyncio
async def test_refresh_loop_does_nothing_once_stopped() -> None:
    stop = asyncio.Event()
    stop.set()
    await refresh_loop._awc_cache_loop(stop)
    assert bulk_flight_category("KJFK") is None
