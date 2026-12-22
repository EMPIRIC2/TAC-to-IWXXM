"""AWC METAR/TAF client: one client per event loop; upstream errors give None.

Regression for the Schemathesis failure on ``GET /api/v1/live-map/stations/{icao}``:
a process-wide ``httpx.AsyncClient`` kept pooled connections from a closed event
loop and raised ``RuntimeError: Event loop is closed`` on the next request.
"""

from __future__ import annotations

import asyncio
from collections.abc import Iterator

import httpx
import pytest
from src.services.map_data_providers import awc_metar_taf


@pytest.fixture(autouse=True)
def _reset_client() -> Iterator[None]:
    awc_metar_taf.set_http_client(None)
    awc_metar_taf._api_cache.clear()
    yield
    awc_metar_taf.set_http_client(None)
    awc_metar_taf._api_cache.clear()


def test_self_made_client_is_rebuilt_for_a_new_event_loop() -> None:
    async def grab() -> httpx.AsyncClient:
        first = awc_metar_taf._get_client()
        assert awc_metar_taf._get_client() is first
        return first

    one = asyncio.run(grab())
    two = asyncio.run(grab())
    assert one is not two


def test_injected_client_is_kept_across_event_loops() -> None:
    injected = httpx.AsyncClient(transport=httpx.MockTransport(lambda _r: httpx.Response(204)))
    awc_metar_taf.set_http_client(injected)

    async def grab() -> httpx.AsyncClient:
        return awc_metar_taf._get_client()

    assert asyncio.run(grab()) is injected
    assert asyncio.run(grab()) is injected


def test_upstream_transport_error_returns_none() -> None:
    def boom(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("refused", request=request)

    awc_metar_taf.set_http_client(httpx.AsyncClient(transport=httpx.MockTransport(boom)))

    async def run() -> tuple[object, object]:
        return (
            await awc_metar_taf.fetch_metar_json("KJFK"),
            await awc_metar_taf.fetch_taf_raw("KJFK"),
        )

    assert asyncio.run(run()) == (None, None)
