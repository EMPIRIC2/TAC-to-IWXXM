"""HTTP byte fetch helpers with injectable client for unit tests."""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from typing import cast

import httpx

ByteFetcher = Callable[[str], Awaitable[bytes]]


async def default_fetch_bytes(url: str, *, timeout_sec: float = 60.0) -> bytes:
    """GET ``url`` and return the response body."""
    async with httpx.AsyncClient(timeout=timeout_sec, follow_redirects=True) as client:
        response = await client.get(url)
        response.raise_for_status()
        return cast(bytes, response.content)


_fetcher: ByteFetcher = default_fetch_bytes


def set_byte_fetcher(fetcher: ByteFetcher | None) -> None:
    """Replace the global fetcher (tests)."""
    global _fetcher
    _fetcher = default_fetch_bytes if fetcher is None else fetcher


async def fetch_bytes(url: str) -> bytes:
    """Fetch via the active byte fetcher."""
    return await _fetcher(url)
