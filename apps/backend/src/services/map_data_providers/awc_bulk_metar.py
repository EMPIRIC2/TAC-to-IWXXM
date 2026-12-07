"""NOAA AWC bulk METAR flight-category cache (metars.cache.csv.gz)."""

from __future__ import annotations

import csv
import gzip
import io
import os
from dataclasses import dataclass
from datetime import UTC, datetime

from .constants import AWC_BULK_METAR_GZ_URL, DEFAULT_BULK_METAR_TTL_SEC
from .fetch_bytes import fetch_bytes
from .ttl_cache import TtlCache


@dataclass(frozen=True)
class BulkMetarRow:
    """
    One row from the AWC bulk METAR CSV.

    Attributes
    ----------
    icao : object
        Field ``icao``.
    observation_time : object
        Field ``observation_time``.
    latitude : object
        Field ``latitude``.
    longitude : object
        Field ``longitude``.
    flight_category : object
        Field ``flight_category``.
    raw_text : object
        Field ``raw_text``.
    """

    icao: str
    observation_time: str
    latitude: float
    longitude: float
    flight_category: str
    raw_text: str


_bulk: TtlCache[dict[str, BulkMetarRow]] = TtlCache()


def bulk_metar_ttl_sec() -> float:
    """
    TTL for the bulk METAR snapshot.

    Returns
    -------
    object
        Return value.
    """
    raw = os.getenv("AWC_BULK_METAR_TTL_SEC", str(DEFAULT_BULK_METAR_TTL_SEC))
    try:
        return max(60.0, float(raw))
    except ValueError:
        return float(DEFAULT_BULK_METAR_TTL_SEC)


def parse_bulk_metar_csv(text: str) -> dict[str, BulkMetarRow]:
    """
    Parse decompressed AWC ``metars.cache.csv`` text.

    Parameters
    ----------
    text : object
        Argument ``text``.

    Returns
    -------
    object
        Return value.

    Returns
    -------
    object
        Return value.
    """
    reader = csv.DictReader(io.StringIO(text))
    rows: dict[str, BulkMetarRow] = {}
    for record in reader:
        station = (record.get("station_id") or "").strip().upper()
        if len(station) != 4:
            continue
        lat_s = record.get("latitude") or ""
        lon_s = record.get("longitude") or ""
        try:
            lat = float(lat_s)
            lon = float(lon_s)
        except ValueError:
            continue
        category = (record.get("flight_category") or "").strip().upper()
        if not category:
            continue
        rows[station] = BulkMetarRow(
            icao=station,
            observation_time=str(record.get("observation_time") or ""),
            latitude=lat,
            longitude=lon,
            flight_category=category,
            raw_text=str(record.get("raw_text") or ""),
        )
    return rows


async def refresh_bulk_metar(*, url: str = AWC_BULK_METAR_GZ_URL) -> dict[str, BulkMetarRow]:
    """
    Download and parse the bulk METAR cache.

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
    payload = await fetch_bytes(url)
    text = gzip.decompress(payload).decode("utf-8", errors="replace")
    rows = parse_bulk_metar_csv(text)
    _bulk.put(rows, fetched_at=datetime.now(UTC))
    return rows


async def get_bulk_metar_map(*, force: bool = False) -> dict[str, BulkMetarRow]:
    """
    Return the cached bulk METAR map, refreshing when stale.

    Parameters
    ----------
    force : object
        Argument ``force``.

    Returns
    -------
    object
        Return value.

    Returns
    -------
    object
        Return value.
    """
    ttl = bulk_metar_ttl_sec()
    if not force:
        cached = _bulk.get(ttl)
        if cached is not None:
            return cached
    return await refresh_bulk_metar()


def bulk_metar_status() -> dict[str, object]:
    """
    Provider status for ops surfaces.

    Returns
    -------
    object
        Return value.
    """
    return {
        "provider": "awc_bulk_metar",
        "url": AWC_BULK_METAR_GZ_URL,
        "ttl_sec": bulk_metar_ttl_sec(),
        "age_sec": _bulk.age_seconds(),
        "row_count": len(_bulk.get(bulk_metar_ttl_sec()) or {}),
    }


def bulk_flight_category(icao: str) -> str | None:
    """
    Flight category for one ICAO from the bulk cache, when present.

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
    cached = _bulk.get(bulk_metar_ttl_sec())
    if cached is None:
        return None
    row = cached.get(icao.strip().upper())
    return row.flight_category if row is not None else None


def clear_bulk_metar_cache() -> None:
    """Tests only."""
    _bulk.clear()
