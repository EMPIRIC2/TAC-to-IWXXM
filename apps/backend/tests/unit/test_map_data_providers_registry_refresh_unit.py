"""Map data provider HTTP/registry refresh edges (file-budget split)."""

from __future__ import annotations

import gzip

import httpx
import pytest
from map_data_providers_test_support import SAMPLE_CSV, SAMPLE_STATIONS
from src.services.map_data_providers import awc_bulk_metar, awc_metar_taf, awc_stations, ourairports_runways, registry
from src.services.map_data_providers.awc_bulk_metar import BulkMetarRow, parse_bulk_metar_csv
from src.services.map_data_providers.awc_metar_taf import seed_api_cache
from src.services.map_data_providers.awc_stations import AwcStation, parse_stations_json
from src.services.map_data_providers.fetch_bytes import set_byte_fetcher
from src.services.map_data_providers.ourairports_runways import Runway, RunwayEnd
from src.services.map_data_providers.refresh_loop import stop_awc_provider_refresh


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
