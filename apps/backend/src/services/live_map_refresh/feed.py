"""Read raw report rows from the aviation weather feed, one area at a time."""

from __future__ import annotations

from collections.abc import Awaitable, Callable

type Tile = tuple[float, float, float, float]

type FetchTile = Callable[[Tile], Awaitable[list[dict[str, object]]]]

REFRESH_TILES: tuple[Tile, ...] = (
    (-130.0, 25.0, -65.0, 50.0),
    (-10.0, 35.0, 30.0, 70.0),
    (100.0, -45.0, 180.0, 10.0),
    (-80.0, -55.0, -30.0, 15.0),
    (15.0, -35.0, 52.0, 38.0),
)


async def fetch_bbox(bbox: Tile) -> list[dict[str, object]]:
    """Read one box from the aviation weather feed.

    Parameters
    ----------
    bbox : Tile
        West, south, east, and north.

    Returns
    -------
    list[dict[str, object]]
        Feed rows for that box.

    Examples
    --------
    >>> import asyncio
    >>> from unittest.mock import patch
    >>> class Offline:
    ...     async def __aenter__(self): return self
    ...     async def __aexit__(self, *_args): return None
    ...     async def fetch_map_rows(self, bbox): return [{"icaoId": "KJFK"}]
    >>> with patch("src.clients.aviation_weather_client.AviationWeatherClient", Offline):
    ...     asyncio.run(fetch_bbox(bbox=(-75.0, 40.0, -73.0, 42.0)))
    [{'icaoId': 'KJFK'}]
    """
    from src.clients.aviation_weather_client import AviationWeatherClient

    async with AviationWeatherClient() as client:
        rows = await client.fetch_map_rows(bbox)
    return [dict(row) for row in rows]
