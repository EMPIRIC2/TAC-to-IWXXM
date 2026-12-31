"""The weather client with each answer kept in a JSON file."""

import asyncio
import hashlib
import json
from datetime import datetime
from pathlib import Path
from typing import Any, cast

import httpx

from .client import AviationWeatherClient


class CachedAviationWeatherClient(AviationWeatherClient):
    """The same client with each answer kept in a JSON file, so that tests can repeat a run.

    Attributes
    ----------
    cache_dir : Path
        Folder that holds the files.
    ttl : int
        Seconds that a file stays valid.
    """

    def __init__(self, cache_dir: Path | None = None, ttl: int = 3600, timeout: float = 30.0) -> None:
        """Make the cache folder when it is missing.

        Parameters
        ----------
        cache_dir : Path | None
            Folder for the files. The default is ``data/_test-data/aviation-weather-cache``.
        ttl : int
            Seconds that a file stays valid.
        timeout : float
            Seconds to wait for one request.
        """
        super().__init__(timeout=timeout)
        self.cache_dir = cache_dir or Path("data/_test-data/aviation-weather-cache")
        self.ttl = ttl  # Time to live in seconds
        self.cache_dir.mkdir(parents=True, exist_ok=True)

    def _cache_key(self, *args: object) -> str:
        """Turn the arguments of a request into a file name.

        Parameters
        ----------
        *args : object
            Values that make the request unique.

        Returns
        -------
        str
            MD5 of the values as hex text.
        """
        key_str = "_".join(str(arg) for arg in args)
        return hashlib.md5(key_str.encode()).hexdigest()

    def _get_cache_path(self, key: str) -> Path:
        """Give the file for one key.

        Parameters
        ----------
        key : str
            Result of ``_cache_key``.

        Returns
        -------
        Path
            File in the cache folder.
        """
        return self.cache_dir / f"{key}.json"

    def _is_cache_valid(self, cache_path: Path) -> bool:
        """Say whether a file exists and is younger than ``ttl``.

        Parameters
        ----------
        cache_path : Path
            File to check.

        Returns
        -------
        bool
            True when the file can be used.
        """
        if not cache_path.exists():
            return False

        mtime = datetime.fromtimestamp(cache_path.stat().st_mtime)
        age = datetime.now() - mtime
        return age.total_seconds() < self.ttl

    async def fetch_metars_by_bbox(
        self, bbox: tuple[float, float, float, float], hours: int = 2, format_type: str = "json"
    ) -> list[dict[str, Any]]:
        """Read every METAR in one box, from the file when it is still valid.

        Parameters
        ----------
        bbox : tuple[float, float, float, float]
            Min longitude, min latitude, max longitude, and max latitude.
        hours : int
            How many hours back to search.
        format_type : str
            ``json`` or ``raw``.

        Returns
        -------
        list[dict[str, Any]]
            One row per report.
        """
        cache_key = self._cache_key("bbox", bbox, hours, format_type)
        cache_path = self._get_cache_path(cache_key)

        # Check cache
        if self._is_cache_valid(cache_path):

            def _read_cache() -> list[dict[str, Any]]:
                """Read the file.

                Returns
                -------
                list[dict[str, Any]]
                    Rows stored before.
                """
                with open(cache_path) as f:
                    return cast(list[dict[str, Any]], json.load(f))

            return await asyncio.to_thread(_read_cache)

        # Fetch fresh data
        data = await super().fetch_metars_by_bbox(bbox, hours, format_type)

        # Save to cache
        def _write_cache() -> None:
            """Write the new rows to the file."""
            with open(cache_path, "w") as f:
                json.dump(data, f, indent=2)

        await asyncio.to_thread(_write_cache)

        return data

    async def fetch_random_sample(
        self, count: int = 100, regions: list[tuple[float, float, float, float]] | None = None, hours: int = 2
    ) -> list[dict[str, Any]]:
        """Read a sample of METARs, from the file when it is still valid. The file does not depend on ``regions``.

        Parameters
        ----------
        count : int
            Largest number of reports to return.
        regions : list[tuple[float, float, float, float]] | None
            Boxes to read. The default is five boxes on five continents.
        hours : int
            How many hours back to search.

        Returns
        -------
        list[dict[str, Any]]
            At most ``count`` rows.
        """
        # For reproducibility, use a fixed seed for test sampling
        cache_key = self._cache_key("sample", count, hours)
        cache_path = self._get_cache_path(cache_key)

        # Check cache
        if self._is_cache_valid(cache_path):

            def _read_cache() -> list[dict[str, Any]]:
                """Read the file.

                Returns
                -------
                list[dict[str, Any]]
                    Rows stored before.
                """
                with open(cache_path) as f:
                    return cast(list[dict[str, Any]], json.load(f))

            return await asyncio.to_thread(_read_cache)

        # Fetch fresh data
        data = await super().fetch_random_sample(count, regions, hours)

        # Save to cache
        def _write_cache() -> None:
            """Write the new rows to the file."""
            with open(cache_path, "w") as f:
                json.dump(data, f, indent=2)

        await asyncio.to_thread(_write_cache)

        return data

    # Override sync wrappers to properly handle caching parameters
    def fetch_metars_by_bbox_sync(
        self, bbox: tuple[float, float, float, float], hours: int = 2, format_type: str = "json"
    ) -> list[dict[str, Any]]:
        """Run the cached ``fetch_metars_by_bbox`` from code that is not async.

        Parameters
        ----------
        bbox : tuple[float, float, float, float]
            Min longitude, min latitude, max longitude, and max latitude.
        hours : int
            How many hours back to search.
        format_type : str
            ``json`` or ``raw``.

        Returns
        -------
        list[dict[str, Any]]
            One row per report.
        """

        async def _fetch() -> list[dict[str, Any]]:
            """Open a connection and run the async method.

            Returns
            -------
            list[dict[str, Any]]
                Rows of the async method.
            """
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                # Create a temporary cached client instance for this request
                temp_self = CachedAviationWeatherClient(cache_dir=self.cache_dir, ttl=self.ttl, timeout=self.timeout)
                temp_self._client = client
                return await temp_self.fetch_metars_by_bbox(bbox, hours, format_type)

        return asyncio.run(_fetch())

    def fetch_random_sample_sync(
        self, count: int = 100, regions: list[tuple[float, float, float, float]] | None = None, hours: int = 2
    ) -> list[dict[str, Any]]:
        """Run the cached ``fetch_random_sample`` from code that is not async.

        Parameters
        ----------
        count : int
            Largest number of reports to return.
        regions : list[tuple[float, float, float, float]] | None
            Boxes to read. The default is five boxes on five continents.
        hours : int
            How many hours back to search.

        Returns
        -------
        list[dict[str, Any]]
            At most ``count`` rows.
        """

        async def _fetch() -> list[dict[str, Any]]:
            """Open a connection and run the async method.

            Returns
            -------
            list[dict[str, Any]]
                Rows of the async method.
            """
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                # Create a temporary cached client instance for this request
                temp_self = CachedAviationWeatherClient(cache_dir=self.cache_dir, ttl=self.ttl, timeout=self.timeout)
                temp_self._client = client
                return await temp_self.fetch_random_sample(count, regions, hours)

        return asyncio.run(_fetch())
