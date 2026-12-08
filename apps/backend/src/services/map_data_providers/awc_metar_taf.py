"""Live METAR/TAF from AWC Data API with short TTL."""

from __future__ import annotations

import asyncio
import json
import os
from datetime import UTC, datetime
from typing import Any, cast

import httpx

from .constants import AWC_METAR_URL, AWC_TAF_URL, DEFAULT_AWC_API_TTL_SEC
from .ttl_cache import TtlCache

_ApiKey = tuple[str, str]  # (icao, kind) kind metar|taf

_api_cache: TtlCache[dict[_ApiKey, object]] = TtlCache()
_client: httpx.AsyncClient | None = None
# Event loop that the self-made client belongs to; None for an injected client.
_client_loop: asyncio.AbstractEventLoop | None = None


def api_ttl_sec() -> float:
    """
    Public helper ``api_ttl_sec``.

    Returns
    -------
    object
        Return value.
    """
    raw = os.getenv("AWC_MAP_DATA_API_TTL_SEC", str(DEFAULT_AWC_API_TTL_SEC))
    try:
        return max(30.0, float(raw))
    except ValueError:
        return float(DEFAULT_AWC_API_TTL_SEC)


def _get_client() -> httpx.AsyncClient:
    """
    Internal helper ``_get_client``.

    ``_get_client``.

    Returns
    -------
    object
        Return value.
    """
    global _client, _client_loop
    try:
        loop: asyncio.AbstractEventLoop | None = asyncio.get_running_loop()
    except RuntimeError:
        loop = None
    # A pooled connection cannot move between event loops. Make a new client
    # when the loop that owns the self-made client is gone or different.
    stale = loop is not None and _client_loop is not None and _client_loop is not loop
    if _client is None or stale:
        _client = httpx.AsyncClient(timeout=30.0, follow_redirects=True)
        _client_loop = loop
    return _client


async def _get_or_none(url: str, params: dict[str, str]) -> httpx.Response | None:
    """
    GET from AWC; ``None`` when the upstream cannot be reached.

    Parameters
    ----------
    url : str
        AWC endpoint.
    params : dict[str, str]
        Query parameters.

    Returns
    -------
    httpx.Response or None
        Response, or ``None`` on a transport error or timeout.
    """
    try:
        return await _get_client().get(url, params=params)
    except httpx.HTTPError:
        return None


def _parse_metar_json_payload(content: bytes) -> list[object] | None:
    """
    Parse AWC METAR JSON list body (unit-tested for decode/empty branches).

    Parameters
    ----------
    content : object
        Argument ``content``.

    Returns
    -------
    object
        Return value.

    Returns
    -------
    object
        Return value.
    """
    try:
        payload = json.loads(content.decode("utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None
    if not isinstance(payload, list) or not payload:
        return None
    return cast(list[object], payload)


def set_http_client(client: httpx.AsyncClient | None) -> None:
    """
    Replace the shared HTTP client (tests).

    Parameters
    ----------
    client : object
        Argument ``client``.
    """
    global _client, _client_loop
    prior = _client
    _client = client
    _client_loop = None
    if prior is not None and prior is not client:
        aclose = getattr(prior, "aclose", None)
        if callable(aclose):
            try:
                asyncio.get_running_loop()
            except RuntimeError:
                coro = aclose()
                if asyncio.iscoroutine(coro):
                    asyncio.run(coro)


async def fetch_metar_json(icao: str) -> dict[str, Any] | None:
    """
    Latest METAR JSON object for one ICAO.

    Parameters
    ----------
    icao : object
        Argument ``icao``.

    Returns
    -------
    object
        Return value.

    Returns
    -------
    object
        Return value.
    """
    code = icao.strip().upper()
    if len(code) != 4:
        return None
    key: _ApiKey = (code, "metar")
    bucket = _api_cache.get(api_ttl_sec()) or {}
    if key in bucket:
        row = bucket[key]
        return cast(dict[str, Any], row) if isinstance(row, dict) else None
    response = await _get_or_none(AWC_METAR_URL, {"ids": code, "format": "json"})
    if response is None or response.status_code >= 400 or response.status_code == 204:
        return None
    if not response.content or not response.content.strip():
        return None
    rows = _parse_metar_json_payload(response.content)
    if rows is None:
        return None
    first_obj = rows[0]
    if not isinstance(first_obj, dict):
        return None
    row = cast(dict[str, Any], first_obj)
    fresh = _api_cache.get(api_ttl_sec()) or {}
    fresh[key] = row
    _api_cache.put(fresh, fetched_at=datetime.now(UTC))
    return row


async def fetch_taf_raw(icao: str) -> str | None:
    """
    Latest TAF raw text for one ICAO.

    Parameters
    ----------
    icao : object
        Argument ``icao``.

    Returns
    -------
    object
        Return value.

    Returns
    -------
    object
        Return value.
    """
    code = icao.strip().upper()
    if len(code) != 4:
        return None
    key: _ApiKey = (code, "taf")
    bucket = _api_cache.get(api_ttl_sec()) or {}
    if key in bucket:
        text = bucket[key]
        return str(text) if text is not None else None
    response = await _get_or_none(AWC_TAF_URL, {"ids": code, "format": "raw"})
    if response is None or response.status_code >= 400:
        return None
    text = response.text.strip()
    fresh = _api_cache.get(api_ttl_sec()) or {}
    fresh[key] = text or None
    _api_cache.put(fresh, fetched_at=datetime.now(UTC))
    return text or None


def seed_api_cache(icao: str, *, metar: dict[str, Any] | None = None, taf: str | None = None) -> None:
    """
    Tests: inject cached API rows.

    Parameters
    ----------
    icao : object
        Argument ``icao``.
    metar : object
        Argument ``metar``.
    taf : object
        Argument ``taf``.
    """
    code = icao.strip().upper()
    bucket: dict[_ApiKey, object] = dict(_api_cache.get(api_ttl_sec()) or {})
    if metar is not None:
        bucket[(code, "metar")] = metar
    if taf is not None:
        bucket[(code, "taf")] = taf
    _api_cache.put(bucket, fetched_at=datetime.now(UTC))


def api_status() -> dict[str, object]:
    """
    Public helper ``api_status``.

    Returns
    -------
    object
        Return value.
    """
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
