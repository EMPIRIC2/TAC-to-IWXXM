"""Load stored station reports for one period from the active store (FR-090).

The overview needs the raw rows (convert result, issue codes) and arbitrary
period bounds, which the graded list payload does not give. Both stores keep
90 days of reports, so a period can start at most 90 days ago.
[Corpus: fr FR-090..FR-097] [Corpus: data-flows]
"""

from __future__ import annotations

from datetime import datetime
from typing import Final

from src.services.station_health_metrics import window_timedelta
from src.services.station_health_store import StationHealthStore, get_station_health_store
from src.services.station_health_types import StationHealthStoreProtocol, StationMeta, StationRecord

RETENTION_DAYS: Final[int] = 90

WindowRows = tuple[dict[str, StationMeta], list[StationRecord]]


def retention_start(now: datetime) -> datetime:
    """
    Return the oldest instant the stores still keep.

    Parameters
    ----------
    now : datetime
        Current UTC time.

    Returns
    -------
    datetime
        ``now`` minus 90 days.
    """
    return now - window_timedelta("90d")


def _memory_rows(store: StationHealthStore, start: datetime, end: datetime) -> WindowRows:
    """
    Copy registry metadata and rows in ``[start, end)`` from the memory store.

    Parameters
    ----------
    store : StationHealthStore
        In-memory store.
    start : datetime
        Inclusive start (UTC).
    end : datetime
        Exclusive end (UTC).

    Returns
    -------
    WindowRows
        Station metadata by ICAO and rows in the period.
    """
    with store._lock:
        stations = dict(store._stations)
        rows = [row for row in store._records if start <= row.observed_at < end]
    return stations, rows


def _postgres_rows(store: StationHealthStoreProtocol, start: datetime, end: datetime) -> WindowRows:
    """
    Load registry metadata and rows in ``[start, end)`` from the Postgres store.

    Parameters
    ----------
    store : StationHealthStoreProtocol
        Postgres store (has ``_engine``).
    start : datetime
        Inclusive start (UTC).
    end : datetime
        Exclusive end (UTC).

    Returns
    -------
    WindowRows
        Station metadata by ICAO and rows in the period.
    """
    from src.services.station_health_postgres_load import load_window_rows

    engine = getattr(store, "_engine")  # noqa: B009 - protocol does not declare the engine
    registry, records = load_window_rows(engine, cutoff=start, product_filter=None)
    stations: dict[str, StationMeta] = {}
    for icao, raw in registry.items():
        name, country = raw.get("name"), raw.get("country")
        stations[icao] = StationMeta(
            icao=icao,
            name=str(name) if name is not None else None,
            country=str(country) if country is not None else None,
        )
    return stations, [row for row in records if row.observed_at < end]


def load_period_rows(start: datetime, end: datetime) -> WindowRows:
    """
    Load station metadata and stored rows for ``[start, end)``.

    Parameters
    ----------
    start : datetime
        Inclusive start (UTC).
    end : datetime
        Exclusive end (UTC).

    Returns
    -------
    WindowRows
        Station metadata by ICAO and rows. A store type that this module does
        not know returns no rows.
    """
    store = get_station_health_store()
    if isinstance(store, StationHealthStore):
        return _memory_rows(store, start, end)
    if hasattr(store, "_engine"):
        return _postgres_rows(store, start, end)
    return {}, []


__all__ = ["RETENTION_DAYS", "WindowRows", "load_period_rows", "retention_start"]
