"""Client for the public weather service aviationweather.gov."""

import asyncio
import random
from types import TracebackType
from typing import Any, Self, cast

import httpx


class AviationWeatherAPIError(Exception):
    """The weather service answered with an error or could not be reached.

    Attributes
    ----------
    args : tuple[object, ...]
        The message.
    """

    pass


class AviationWeatherClient:
    """Reads reports from aviationweather.gov.

    Use it with ``async with``. The ``_sync`` methods open their own connection.

    Attributes
    ----------
    BASE_URL : str
        Address of the data API.
    timeout : float
        Seconds to wait for one request.
    """

    BASE_URL = "https://aviationweather.gov/api/data"

    def __init__(self, timeout: float = 30.0) -> None:
        """Keep the timeout. The connection opens in ``__aenter__``.

        Parameters
        ----------
        timeout : float
            Seconds to wait for one request.
        """
        self.timeout = timeout
        self._client: httpx.AsyncClient | None = None

    async def __aenter__(self) -> Self:
        """Open the connection.

        Returns
        -------
        Self
            This client.
        """
        self._client = httpx.AsyncClient(timeout=self.timeout)
        return self

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc_val: BaseException | None,
        exc_tb: TracebackType | None,
    ) -> None:
        """Close the connection.

        Parameters
        ----------
        exc_type : type[BaseException] | None
            Not used.
        exc_val : BaseException | None
            Not used.
        exc_tb : TracebackType | None
            Not used.
        """
        if self._client:
            await self._client.aclose()

    async def fetch_metars_by_bbox(
        self, bbox: tuple[float, float, float, float], hours: int = 2, format_type: str = "json"
    ) -> list[dict[str, Any]]:
        """Read every METAR in one box.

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
            One row per report. Empty when the box has none.
        """
        if not self._client:
            raise RuntimeError("Client not initialized")

        # Callers pass minLon, minLat, maxLon, maxLat. The feed wants minLat, minLon, maxLat, maxLon.
        bbox_str = f"{bbox[1]},{bbox[0]},{bbox[3]},{bbox[2]}"

        try:
            response = await self._client.get(
                f"{self.BASE_URL}/metar",
                params={
                    "bbox": bbox_str,
                    "format": format_type,
                    "hours": hours,
                },
            )
            response.raise_for_status()

            if format_type == "json":
                # Handle empty responses
                if not response.text or response.text.strip() in ["", "[]", "{}"]:
                    return []
                try:
                    return response.json()
                except Exception as e:
                    print(f"Warning: Failed to parse JSON response for bbox {bbox_str}: {e!s}")
                    return []
            else:
                # Parse raw format
                metars: list[Any] = []
                metars.extend({"rawOb": line.strip()} for line in response.text.strip().split("\n") if line.strip())
                return metars

        except httpx.HTTPStatusError as e:
            if e.response.status_code == 404:
                return []
            raise AviationWeatherAPIError(f"HTTP {e.response.status_code}: {e.response.text}") from e
        except httpx.RequestError as e:
            raise AviationWeatherAPIError(f"Request failed: {e!s}") from e

    async def fetch_map_rows(self, bbox: tuple[float, float, float, float]) -> list[dict[str, Any]]:
        """Read METAR, TAF, AIRMET, international SIGMET, and G-AIRMET for one box.

        Parameters
        ----------
        bbox : tuple[float, float, float, float]
            Min longitude, min latitude, max longitude, and max latitude.

        Returns
        -------
        list[dict[str, Any]]
            Rows tagged with ``_feed``. An empty product does not drop the others.

        Examples
        --------
        >>> import asyncio
        >>> from types import SimpleNamespace
        >>> async def get(url, params):
        ...     rows = [{"icaoId": "KJFK"}] if url.endswith("/metar") else []
        ...     return SimpleNamespace(status_code=200, text="rows", json=lambda: rows)
        >>> client = AviationWeatherClient()
        >>> client._client = SimpleNamespace(get=get)
        >>> asyncio.run(client.fetch_map_rows(bbox=(-75.0, 40.0, -73.0, 42.0)))
        [{'icaoId': 'KJFK', '_feed': 'metar'}]
        """
        if not self._client:
            raise RuntimeError("Client not initialized")
        bbox_str = f"{bbox[1]},{bbox[0]},{bbox[3]},{bbox[2]}"
        collected: list[dict[str, Any]] = []
        for path in ("metar", "taf", "airsigmet", "isigmet", "gairmet"):
            params: dict[str, str] = {"bbox": bbox_str, "format": "json"}
            if path == "metar":
                params["hours"] = "24"
            try:
                response = await self._client.get(
                    f"{self.BASE_URL}/{path}",
                    params=params,
                )
            except httpx.RequestError:
                continue
            if response.status_code == 204 or not response.text or not response.text.strip():
                continue
            if response.status_code >= 400:
                continue
            try:
                payload = cast(object, response.json())
            except Exception:
                continue
            if not isinstance(payload, list):
                continue
            for row in cast("list[object]", payload):
                if not isinstance(row, dict):
                    continue
                raw = cast("dict[object, object]", row)
                tagged: dict[str, Any] = {}
                for key, value in raw.items():
                    tagged[str(key)] = value
                tagged["_feed"] = path
                collected.append(tagged)
        return collected

    async def fetch_random_sample(
        self, count: int = 100, regions: list[tuple[float, float, float, float]] | None = None, hours: int = 2
    ) -> list[dict[str, Any]]:
        """Read METARs from several regions and keep a random sample. A region that fails is left out.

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
        if regions is None:
            # Default regions covering diverse areas
            regions = [
                (-130, 25, -65, 50),  # North America
                (-10, 35, 30, 70),  # Europe
                (100, -45, 180, 10),  # Asia-Pacific
                (-80, -55, -30, 15),  # South America
                (15, -35, 52, 38),  # Africa
            ]

        all_metars: list[Any] = []

        # Fetch from each region
        for bbox in regions:
            try:
                metars = await self.fetch_metars_by_bbox(bbox, hours=hours, format_type="json")
                all_metars.extend(metars)
            except Exception:
                # Continue even if one region fails
                continue

        # Random sample if we have more than requested
        if len(all_metars) > count:
            return random.sample(all_metars, count)

        return all_metars

    def fetch_metars_by_bbox_sync(
        self, bbox: tuple[float, float, float, float], hours: int = 2, format_type: str = "json"
    ) -> list[dict[str, Any]]:
        """Run ``fetch_metars_by_bbox`` from code that is not async.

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

        Examples
        --------
        >>> class Offline(AviationWeatherClient):
        ...     async def fetch_metars_by_bbox(self, bbox, hours=2, format_type="json"):
        ...         return [{"icaoId": "KJFK"}]
        >>> Offline().fetch_metars_by_bbox_sync(bbox=(-75.0, 40.0, -73.0, 42.0))
        [{'icaoId': 'KJFK'}]
        """

        async def _fetch() -> list[dict[str, Any]]:
            """Open a connection and run the async method.

            Returns
            -------
            list[dict[str, Any]]
                Rows of the async method.
            """
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                # Create a temporary client instance for this request
                temp_self = self.__class__(timeout=self.timeout)
                temp_self._client = client
                return await temp_self.fetch_metars_by_bbox(bbox, hours, format_type)

        return asyncio.run(_fetch())

    def fetch_random_sample_sync(
        self, count: int = 100, regions: list[tuple[float, float, float, float]] | None = None, hours: int = 2
    ) -> list[dict[str, Any]]:
        """Run ``fetch_random_sample`` from code that is not async.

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
                # Create a temporary client instance for this request
                temp_self = self.__class__(timeout=self.timeout)
                temp_self._client = client
                return await temp_self.fetch_random_sample(count, regions, hours)

        return asyncio.run(_fetch())
