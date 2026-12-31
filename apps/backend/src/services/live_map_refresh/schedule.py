"""Refresh the live map cache area by area until it is told to stop."""

from __future__ import annotations

import asyncio
import logging
import os

from ..live_map_cache import LiveMapCache
from .feed import REFRESH_TILES, FetchTile, Tile, fetch_bbox
from .report_parsing import reports_from_feed
from .translation import Translate, translate_report

logger = logging.getLogger(__name__)

_tasks: dict[int, asyncio.Task[None]] = {}


def pause_seconds() -> float:
    """Seconds between refresh areas. The floor is 60.

    Returns
    -------
    float
        ``LIVE_MAP_REFRESH_SECONDS``, or 300 when the value is missing or invalid.

    Examples
    --------
    >>> pause_seconds() >= 60.0
    True
    """
    raw = os.getenv("LIVE_MAP_REFRESH_SECONDS") or os.getenv("LIVE_MAP_REFRESH_SEC") or "300"
    try:
        return max(60.0, float(raw))
    except ValueError:
        return 300.0


def translation_limit() -> int:
    """How many reports one tick may translate.

    Returns
    -------
    int
        ``LIVE_MAP_IMPORT_LIMIT``, or 40. Values below 1 become 1.

    Examples
    --------
    >>> translation_limit() >= 1
    True
    """
    raw = os.getenv("LIVE_MAP_IMPORT_LIMIT", "40") or "40"
    try:
        value = int(raw)
    except ValueError:
        return 40
    return max(1, value)


async def refresh_tile_limited(
    cache: LiveMapCache,
    fetch: FetchTile,
    index: int,
    tiles: tuple[Tile, ...] = REFRESH_TILES,
    translate: Translate | None = None,
    limit: int | None = None,
) -> tuple[str, int]:
    """Fetch one tile and translate its first reports, unless a refresh is already running.

    Parameters
    ----------
    cache : LiveMapCache
        Cache to write.
    fetch : FetchTile
        Reads one box from the feed.
    index : int
        Tile position. It wraps when it passes the last tile.
    tiles : tuple[Tile, ...]
        Boxes to walk.
    translate : Translate | None
        Translator. Without one, the reports are stored and not translated.
    limit : int | None
        Most reports to translate. The default is ``translation_limit()``.

    Returns
    -------
    tuple[str, int]
        ``stored`` or ``skipped``, and the next tile index.
    """
    if not cache.begin_refresh():
        return "skipped", index
    try:
        rows = await fetch(tiles[index % len(tiles)])
        reports = reports_from_feed(rows)
        for report in reports:
            cache.store(report)
        await asyncio.sleep(0)
        if translate is not None:
            cap = translation_limit() if limit is None else limit
            for report in reports[:cap]:
                xml, issues = await asyncio.to_thread(translate, report.tac, report.product)
                cache.set_translation(report, xml, issues, "ready" if xml else "failed")
    finally:
        cache.end_refresh()
    return "stored", index + 1


async def refresh_tile_fully(
    cache: LiveMapCache,
    fetch: FetchTile,
    index: int,
    tiles: tuple[Tile, ...] = REFRESH_TILES,
    translate: Translate | None = None,
) -> tuple[str, int]:
    """Fetch one tile and translate every report that is not already ready.

    Parameters
    ----------
    cache : LiveMapCache
        Cache to write.
    fetch : FetchTile
        Reads one box from the feed.
    index : int
        Tile position. It wraps when it passes the last tile.
    tiles : tuple[Tile, ...]
        Boxes to walk.
    translate : Translate | None
        Translator. The default is ``translate_report``.

    Returns
    -------
    tuple[str, int]
        ``stored`` or ``skipped``, and the next tile index.
    """
    if not cache.begin_refresh():
        return "skipped", index
    worker = translate if translate is not None else translate_report
    try:
        rows = await fetch(tiles[index % len(tiles)])
        reports = reports_from_feed(rows)
        for report in reports:
            cache.store(report)
        await asyncio.sleep(0)
        for report in reports:
            if cache.status_of(report) == "ready":
                continue
            xml, issues = await asyncio.to_thread(worker, report.tac, report.product)
            cache.set_translation(report, xml, issues, "ready" if xml else "failed")
            await asyncio.sleep(0)
        logger.info("live map region %s stored %s", index % len(tiles), len(reports))
    finally:
        cache.end_refresh()
    return "stored", index + 1


async def refresh_until(
    cache: LiveMapCache,
    fetch: FetchTile,
    stop: asyncio.Event,
    tiles: tuple[Tile, ...] = REFRESH_TILES,
    pause_sec: float = 300.0,
    translate: Translate | None = None,
    drain: bool = False,
) -> None:
    """Walk the tiles until stop is set. One tile per pass.

    Parameters
    ----------
    cache : LiveMapCache
        Cache to write.
    fetch : FetchTile
        Reads one box from the feed.
    stop : asyncio.Event
        Set this to end the loop.
    tiles : tuple[Tile, ...]
        Boxes to walk.
    pause_sec : float
        Seconds between tiles.
    translate : Translate | None
        Translator of the reports.
    drain : bool
        True translates every report of a tile. False stops at the limit.

    Examples
    --------
    >>> from src.services.live_map_cache import cache_from_env
    >>> stop = asyncio.Event()
    >>> async def fetch(bbox):
    ...     stop.set()
    ...     return []
    >>> asyncio.run(refresh_until(cache=cache_from_env(), fetch=fetch, stop=stop))
    """
    index = 0
    step = refresh_tile_fully if drain else refresh_tile_limited
    while not stop.is_set():
        _status, index = await step(cache, fetch, index, tiles, translate)
        if stop.is_set():
            return
        try:
            await asyncio.wait_for(stop.wait(), pause_sec)
        except TimeoutError:
            continue
        return


def start_live_map_refresh(cache: LiveMapCache) -> asyncio.Event | None:
    """Start the tile loop when LIVE_MAP_REFRESH=1. Otherwise do nothing.

    Parameters
    ----------
    cache : LiveMapCache
        Cache the loop writes.

    Returns
    -------
    asyncio.Event | None
        Stop event, or None when the loop is off.

    Examples
    --------
    >>> from unittest.mock import patch
    >>> from src.services.live_map_cache import cache_from_env
    >>> with patch.dict(os.environ, {"LIVE_MAP_REFRESH": "0"}):
    ...     start_live_map_refresh(cache=cache_from_env()) is None
    True
    """
    if os.getenv("LIVE_MAP_REFRESH", "").strip() != "1":
        return None
    stop = asyncio.Event()
    task = asyncio.create_task(refresh_until(cache, fetch_bbox, stop, REFRESH_TILES, pause_seconds(), translate_report))
    _tasks[id(stop)] = task
    return stop


async def stop_live_map_refresh(stop: asyncio.Event | None) -> None:
    """Stop a loop started by start_live_map_refresh.

    Parameters
    ----------
    stop : asyncio.Event | None
        Event returned by start_live_map_refresh.

    Examples
    --------
    >>> asyncio.run(stop_live_map_refresh(stop=None))
    """
    if stop is None:
        return
    stop.set()
    task = _tasks.pop(id(stop), None)
    if task is not None:
        await task
