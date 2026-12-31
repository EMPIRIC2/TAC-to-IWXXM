"""Unit tests for aviation weather clients."""

from __future__ import annotations

import os
from datetime import datetime, timedelta
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock

import httpx
import pytest
from src.clients.aviation_weather_client import (
    AviationWeatherAPIError,
    AviationWeatherClient,
    CachedAviationWeatherClient,
)


class _DummyResponse:
    def __init__(self, text: str, status_code: int = 200, json_payload=None):
        self.text = text
        self.status_code = status_code
        self._json_payload = json_payload

    def raise_for_status(self):
        if self.status_code >= 400:
            request = httpx.Request("GET", "https://example.test")
            response = httpx.Response(self.status_code, text=self.text, request=request)
            raise httpx.HTTPStatusError("boom", request=request, response=response)

    def json(self):
        if isinstance(self._json_payload, Exception):
            raise self._json_payload
        return self._json_payload


@pytest.mark.asyncio
async def test_context_manager_sets_and_closes_client(monkeypatch: pytest.MonkeyPatch) -> None:
    closed = {"value": False}

    class _FakeAsyncClient:
        def __init__(self, timeout):
            self.timeout = timeout

        async def aclose(self):
            closed["value"] = True

    monkeypatch.setattr("src.clients.aviation_weather_client.client.httpx.AsyncClient", _FakeAsyncClient)

    async with AviationWeatherClient(timeout=12.0) as client:
        assert client._client is not None
        assert client._client.timeout == 12.0

    assert closed["value"] is True


@pytest.mark.asyncio
async def test_context_manager_exit_without_client_is_noop() -> None:
    client = AviationWeatherClient()

    await client.__aexit__(None, None, None)

    assert client._client is None


@pytest.mark.asyncio
async def test_fetch_metars_by_bbox_json_raw_and_errors() -> None:
    client = AviationWeatherClient()

    with pytest.raises(RuntimeError, match="Client not initialized"):
        await client.fetch_metars_by_bbox((-1, -1, 1, 1))

    async def get_empty(*_args, **_kwargs):
        return _DummyResponse("[]", status_code=200, json_payload=[])

    async def get_invalid_json(*_args, **_kwargs):
        return _DummyResponse("not-json", status_code=200, json_payload=ValueError("bad json"))

    async def get_raw(*_args, **_kwargs):
        return _DummyResponse("METAR KJFK 101851Z\n\nSPECI KBOS 101900Z", status_code=200)

    request = httpx.Request("GET", "https://example.test")

    async def get_404(*_args, **_kwargs):
        response = httpx.Response(404, request=request, text="missing")
        raise httpx.HTTPStatusError("404", request=request, response=response)

    async def get_req_err(*_args, **_kwargs):
        raise httpx.RequestError("net", request=request)

    seen: dict[str, object] = {}

    async def get_json_seen(*_args, **kwargs):
        seen["params"] = kwargs.get("params")
        return _DummyResponse('[{"icaoId": "KJFK"}]', status_code=200, json_payload=[{"icaoId": "KJFK"}])

    client._client = SimpleNamespace(get=get_json_seen)
    assert await client.fetch_metars_by_bbox((-74.5, 40.0, -73.0, 41.5), format_type="json") == [{"icaoId": "KJFK"}]
    assert seen["params"] == {
        "bbox": "40.0,-74.5,41.5,-73.0",
        "format": "json",
        "hours": 2,
    }

    client._client = SimpleNamespace(get=get_empty)
    assert await client.fetch_metars_by_bbox((-1, -1, 1, 1), format_type="json") == []

    client._client = SimpleNamespace(get=get_invalid_json)
    assert await client.fetch_metars_by_bbox((-1, -1, 1, 1), format_type="json") == []

    client._client = SimpleNamespace(get=get_raw)
    raw = await client.fetch_metars_by_bbox((-1, -1, 1, 1), format_type="raw")
    assert raw == [{"rawOb": "METAR KJFK 101851Z"}, {"rawOb": "SPECI KBOS 101900Z"}]

    client._client = SimpleNamespace(get=get_404)
    assert await client.fetch_metars_by_bbox((-1, -1, 1, 1), format_type="json") == []

    client._client = SimpleNamespace(get=get_req_err)
    with pytest.raises(AviationWeatherAPIError, match="Request failed"):
        await client.fetch_metars_by_bbox((-1, -1, 1, 1), format_type="json")


@pytest.mark.asyncio
async def test_fetch_map_rows_tags_each_feed_and_skips_empty() -> None:
    client = AviationWeatherClient()
    paths: list[str] = []

    async def get(url: str, params: dict[str, object] | None = None):
        paths.append(url.rsplit("/", 1)[-1])
        assert params is not None
        assert params["bbox"] == "40.0,-74.5,41.5,-73.0"
        if url.endswith("/taf"):
            assert "hours" not in params
            return _DummyResponse("", status_code=204)
        if url.endswith("/metar"):
            assert params["hours"] == "24"
            return _DummyResponse(
                "[]",
                status_code=200,
                json_payload=[1, {"icaoId": "KJFK", "rawOb": "METAR"}],
            )
        if url.endswith("/isigmet"):
            raise httpx.RequestError("net", request=httpx.Request("GET", url))
        if url.endswith("/airsigmet"):
            return _DummyResponse("no", status_code=400)
        return _DummyResponse("{}", status_code=200, json_payload={})

    client._client = SimpleNamespace(get=get)
    rows = await client.fetch_map_rows((-74.5, 40.0, -73.0, 41.5))
    assert paths == ["metar", "taf", "airsigmet", "isigmet", "gairmet"]
    assert rows == [{"icaoId": "KJFK", "rawOb": "METAR", "_feed": "metar"}]

    async def bad_json(*_args: object, **_kwargs: object) -> _DummyResponse:
        return _DummyResponse("x", status_code=200, json_payload=ValueError("bad"))

    client._client = SimpleNamespace(get=bad_json)
    assert await client.fetch_map_rows((-74.5, 40.0, -73.0, 41.5)) == []
    with pytest.raises(RuntimeError, match="Client not initialized"):
        await AviationWeatherClient().fetch_map_rows((-1, -1, 1, 1))


@pytest.mark.asyncio
async def test_fetch_random_sample_defaults_and_count_limit(monkeypatch: pytest.MonkeyPatch) -> None:
    client = AviationWeatherClient()

    async def fake_fetch(_bbox, hours, format_type):
        assert hours == 3
        assert format_type == "json"
        return [{"rawOb": "A"}, {"rawOb": "B"}, {"rawOb": "C"}]

    monkeypatch.setattr(client, "fetch_metars_by_bbox", fake_fetch)

    sample = await client.fetch_random_sample(count=2, regions=[(0, 0, 1, 1)], hours=3)
    assert len(sample) == 2


@pytest.mark.asyncio
async def test_fetch_random_sample_continues_when_region_fails(monkeypatch: pytest.MonkeyPatch) -> None:
    client = AviationWeatherClient()
    calls = {"n": 0}

    async def fake_fetch(_bbox, hours=None, format_type=None):
        calls["n"] += 1
        if calls["n"] == 1:
            raise RuntimeError("bad region")
        return [{"rawOb": "OK"}]

    monkeypatch.setattr(client, "fetch_metars_by_bbox", fake_fetch)

    sample = await client.fetch_random_sample(count=10, regions=[(0, 0, 1, 1), (1, 1, 2, 2)])
    assert sample == [{"rawOb": "OK"}]


@pytest.mark.asyncio
async def test_fetch_random_sample_uses_default_regions_and_returns_all(monkeypatch: pytest.MonkeyPatch) -> None:
    client = AviationWeatherClient()
    seen_regions = []

    async def fake_fetch(bbox, hours=None, format_type=None):
        seen_regions.append((bbox, hours, format_type))
        return [{"rawOb": f"{bbox[0]}"}]

    monkeypatch.setattr(client, "fetch_metars_by_bbox", fake_fetch)

    sample = await client.fetch_random_sample(count=10, regions=None, hours=4)

    assert len(seen_regions) == 5
    assert all(hours == 4 and format_type == "json" for _bbox, hours, format_type in seen_regions)
    assert len(sample) == 5


def test_sync_wrappers_use_asyncio_run(monkeypatch: pytest.MonkeyPatch) -> None:
    client = AviationWeatherClient()

    async def fake_bbox(self, bbox, hours, format_type):
        return [{"bbox": bbox, "hours": hours, "format": format_type}]

    async def fake_sample(self, count, regions, hours):
        return [{"count": count, "hours": hours, "regions": regions}]

    monkeypatch.setattr(AviationWeatherClient, "fetch_metars_by_bbox", fake_bbox)
    monkeypatch.setattr(AviationWeatherClient, "fetch_random_sample", fake_sample)

    bbox_result = client.fetch_metars_by_bbox_sync((0, 0, 1, 1), hours=4, format_type="json")
    sample_result = client.fetch_random_sample_sync(count=5, regions=[(0, 0, 1, 1)], hours=6)

    assert bbox_result[0]["hours"] == 4
    assert sample_result[0]["count"] == 5


def test_cached_client_key_path_and_cache_validity(tmp_path: Path) -> None:
    client = CachedAviationWeatherClient(cache_dir=tmp_path, ttl=10)

    key = client._cache_key("bbox", (1, 2, 3, 4), 2, "json")
    path = client._get_cache_path(key)

    assert len(key) == 32
    assert path == tmp_path / f"{key}.json"

    assert client._is_cache_valid(path) is False

    path.write_text("[]", encoding="utf-8")
    assert client._is_cache_valid(path) is True

    stale_time = (datetime.now() - timedelta(seconds=100)).timestamp()
    os.utime(path, (stale_time, stale_time))
    assert client._is_cache_valid(path) is False


@pytest.mark.asyncio
async def test_cached_fetch_uses_cache_and_writes_cache(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    client = CachedAviationWeatherClient(cache_dir=tmp_path, ttl=3600)

    async def fake_super_bbox(self, bbox, hours, format_type):
        return [{"bbox": list(bbox), "hours": hours, "format": format_type}]

    async def fake_super_sample(self, count, regions, hours):
        return [{"count": count, "hours": hours, "regions": regions or []}]

    monkeypatch.setattr(AviationWeatherClient, "fetch_metars_by_bbox", fake_super_bbox)
    monkeypatch.setattr(AviationWeatherClient, "fetch_random_sample", fake_super_sample)

    first_bbox = await client.fetch_metars_by_bbox((1, 2, 3, 4), hours=2, format_type="json")
    first_sample = await client.fetch_random_sample(count=3, regions=[(0, 0, 1, 1)], hours=2)

    assert first_bbox[0]["hours"] == 2
    assert first_sample[0]["count"] == 3

    # Cache hit path should load persisted JSON and not call parent methods.
    monkeypatch.setattr(
        AviationWeatherClient, "fetch_metars_by_bbox", AsyncMock(side_effect=AssertionError("should not call"))
    )
    monkeypatch.setattr(
        AviationWeatherClient, "fetch_random_sample", AsyncMock(side_effect=AssertionError("should not call"))
    )

    second_bbox = await client.fetch_metars_by_bbox((1, 2, 3, 4), hours=2, format_type="json")
    second_sample = await client.fetch_random_sample(count=3, regions=[(0, 0, 1, 1)], hours=2)

    assert second_bbox == first_bbox
    assert second_sample[0]["count"] == first_sample[0]["count"]
    assert second_sample[0]["hours"] == first_sample[0]["hours"]


def test_cached_sync_wrappers(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    client = CachedAviationWeatherClient(cache_dir=tmp_path, ttl=3600)

    async def fake_bbox(self, bbox, hours, format_type):
        return [{"bbox": bbox, "hours": hours, "format": format_type}]

    async def fake_sample(self, count, regions, hours):
        return [{"count": count, "regions": regions, "hours": hours}]

    monkeypatch.setattr(CachedAviationWeatherClient, "fetch_metars_by_bbox", fake_bbox)
    monkeypatch.setattr(CachedAviationWeatherClient, "fetch_random_sample", fake_sample)

    assert client.fetch_metars_by_bbox_sync((0, 0, 1, 1), hours=2, format_type="json")[0]["format"] == "json"
    assert client.fetch_random_sample_sync(count=4, regions=[(1, 1, 2, 2)], hours=5)[0]["count"] == 4
