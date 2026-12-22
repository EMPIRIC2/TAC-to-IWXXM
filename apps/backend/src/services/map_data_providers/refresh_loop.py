"""Background refresh for AWC bulk METAR (~5 min cadence)."""

from __future__ import annotations

import asyncio
import logging
import os

from .awc_bulk_metar import bulk_metar_ttl_sec, refresh_bulk_metar
from .awc_stations import get_stations

logger = logging.getLogger(__name__)

_tasks: dict[int, asyncio.Task[None]] = {}


async def _awc_cache_loop(stop: asyncio.Event) -> None:
    """
    Warm bulk METAR and stations on a schedule.

    Parameters
    ----------
    stop : object
        Argument ``stop``.
    """
    while not stop.is_set():
        try:
            await refresh_bulk_metar()
            logger.info("awc bulk METAR cache refreshed")
        except Exception:
            logger.exception("awc bulk METAR refresh failed")
        try:
            await get_stations()
        except Exception:
            logger.exception("awc stations refresh failed")
        pause = bulk_metar_ttl_sec()
        try:
            await asyncio.wait_for(stop.wait(), timeout=pause)
        except TimeoutError:
            continue
        return


def awc_provider_refresh_enabled() -> bool:
    """
    When off, only on-demand API refresh runs.

    Returns
    -------
    object
        Return value.
    """
    return os.getenv("AWC_MAP_PROVIDER_REFRESH", "1").strip() not in {"", "0", "false", "False"}


def start_awc_provider_refresh() -> asyncio.Event | None:
    """
    Start bulk/station warm loop when enabled.

    Returns
    -------
    object
        Return value.
    """
    if not awc_provider_refresh_enabled():
        return None
    stop = asyncio.Event()
    task = asyncio.create_task(_awc_cache_loop(stop))
    _tasks[id(stop)] = task
    return stop


async def stop_awc_provider_refresh(stop: asyncio.Event | None) -> None:
    """
    Public helper ``stop_awc_provider_refresh``.

    Parameters
    ----------
    stop : object
        Argument ``stop``.
    """
    if stop is None:
        return
    stop.set()
    task = _tasks.pop(id(stop), None)
    if task is not None:
        await task
