"""Live METAR/TAF from AWC Data API with short TTL."""

from __future__ import annotations

import os
from datetime import UTC, datetime
from typing import Any, cast

import httpx

from .constants import AWC_METAR_URL, AWC_TAF_URL, DEFAULT_AWC_API_TTL_SEC
from .ttl_cache import TtlCache

_ApiKey = tuple[str, str]  # (icao, kind) kind metar|taf

_api_cache: TtlCache[dict[_ApiKey, object]] = TtlCache()
_client: httpx.AsyncClient | None = None


def api_ttl_sec() -> float:
    """Public helper ``api_ttl_sec``."""
    raw = os.getenv("AWC_MAP_DATA_API_TTL_SEC", str(DEFAULT_AWC_API_TTL_SEC))
    try:
        return max(30.0, float(raw))
    except ValueError:
        return float(DEFAULT_AWC_API_TTL_SEC)


def _get_client() -> httpx.AsyncClient:
    global _client
    if _client is None:
        _client = httpx.AsyncClient(timeout=30.0, follow_redirects=True)
    return _client


def set_http_client(client: httpx.AsyncClient | None) -> None:
    """Replace the shared HTTP client (tests)."""
    global _client
    _client = client


async def fetch_metar_json(icao: str) -> dict[str, Any] | None:
    """Latest METAR JSON object for one ICAO."""
    code = icao.strip().upper()
    if len(code) != 4:
        return None
    key: _ApiKey = (code, "metar")
    bucket = _api_cache.get(api_ttl_sec()) or {}
    if key in bucket:
        row = bucket[key]
        return cast(dict[str, Any], row) if isinstance(row, dict) else None
    client = _get_client()
    response = await client.get(AWC_METAR_URL, params={"ids": code, "format": "json"})
    if response.status_code >= 400 or response.status_code == 204:
        return None
    if not response.content or not response.content.strip():
        return None
    try:
        payload = response.json()
    except ValueError:
        return None
    if not isinstance(payload, list) or not payload:
        return None
    first = payload[0]
    if not isinstance(first, dict):
        return None
    row = cast(dict[str, Any], first)
    fresh = _api_cache.get(api_ttl_sec()) or {}
    fresh[key] = row
    _api_cache.put(fresh, fetched_at=datetime.now(UTC))
    return row


async def fetch_taf_raw(icao: str) -> str | None:
    """Latest TAF raw text for one ICAO."""
    code = icao.strip().upper()
    if len(code) != 4:
        return None
    key: _ApiKey = (code, "taf")
    bucket = _api_cache.get(api_ttl_sec()) or {}
    if key in bucket:
        text = bucket[key]
        return str(text) if text is not None else None
    client = _get_client()
    response = await client.get(AWC_TAF_URL, params={"ids": code, "format": "raw"})
    if response.status_code >= 400:
        return None
    text = response.text.strip()
    fresh = _api_cache.get(api_ttl_sec()) or {}
    fresh[key] = text or None
    _api_cache.put(fresh, fetched_at=datetime.now(UTC))
    return text or None


def seed_api_cache(icao: str, *, metar: dict[str, Any] | None = None, taf: str | None = None) -> None:
    """Tests: inject cached API rows."""
    code = icao.strip().upper()
    bucket: dict[_ApiKey, object] = dict(_api_cache.get(api_ttl_sec()) or {})
    if metar is not None:
        bucket[(code, "metar")] = metar
    if taf is not None:
        bucket[(code, "taf")] = taf
    _api_cache.put(bucket, fetched_at=datetime.now(UTC))


def api_status() -> dict[str, object]:
    """Public helper ``api_status``."""
    bucket = _api_cache.get(api_ttl_sec()) or {}
    return {
        "provider": "awc_live_api",
        "metar_url": AWC_METAR_URL,
        "taf_url": AWC_TAF_URL,
        "ttl_sec": api_ttl_sec(),
        "age_sec": _api_cache.age_seconds(),
        "cached_keys": len(bucket),
    }


def clear_api_cache() -> None:
    """Public helper ``clear_api_cache``."""
    _api_cache.clear()
