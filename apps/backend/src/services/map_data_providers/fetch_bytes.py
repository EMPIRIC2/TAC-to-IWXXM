"""HTTP byte fetch helpers with injectable client for unit tests."""

from __future__ import annotations

from collections.abc import Awaitable, Callable

import httpx

ByteFetcher = Callable[[str], Awaitable[bytes]]


async def default_fetch_bytes(url: str, *, timeout_sec: float = 60.0) -> bytes:
    """
    GET ``url`` and return the response body.

    Parameters
    ----------
    url : object
        Argument ``url``.
    timeout_sec : object
        Argument ``timeout_sec``.

    Returns
    -------
    object
        Return value.

    Returns
    -------
    object
        Return value.
    """
    async with httpx.AsyncClient(timeout=timeout_sec, follow_redirects=True) as client:
        response = await client.get(url)
        response.raise_for_status()
        return response.content


_fetcher: ByteFetcher = default_fetch_bytes


def set_byte_fetcher(fetcher: ByteFetcher | None) -> None:
    """
    Replace the global fetcher (tests).

    Parameters
    ----------
    fetcher : object
        Argument ``fetcher``.
    """
    global _fetcher
    _fetcher = default_fetch_bytes if fetcher is None else fetcher


async def fetch_bytes(url: str) -> bytes:
    """
    Fetch via the active byte fetcher.

    Parameters
    ----------
    url : object
        Argument ``url``.

    Returns
    -------
    object
        Return value.

    Returns
    -------
    object
        Return value.
    """
    return await _fetcher(url)
