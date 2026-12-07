"""In-process TTL cache for map data provider snapshots."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime


@dataclass
class TtlEntry[T]:
    """
    One cached value with fetch time.

    Attributes
    ----------
    fetched_at : object
        Field ``fetched_at``.
    value : object
        Field ``value``.
    """

    fetched_at: datetime
    value: T


class TtlCache[T]:
    """
    Thread-unsafe TTL store; one API process owns refresh and reads.

    Attributes
    ----------
    _entry : TtlEntry[T] | None
        Cached snapshot, when present.
    """

    def __init__(self) -> None:
        """Initialize an empty TTL cache."""
        self._entry: TtlEntry[T] | None = None

    def get(self, ttl_sec: float, *, now: datetime | None = None) -> T | None:
        """
        Return the value when younger than ``ttl_sec``.

        Parameters
        ----------
        ttl_sec : float
            Maximum age in seconds.
        now : datetime | None
            Reference time; defaults to current UTC.

        Returns
        -------
        T | None
            Cached value when fresh, else ``None``.
        """
        if self._entry is None:
            return None
        clock = now if now is not None else datetime.now(UTC)
        age = (clock - self._entry.fetched_at).total_seconds()
        if age >= ttl_sec:
            return None
        return self._entry.value

    def put(self, value: T, *, fetched_at: datetime | None = None) -> None:
        """
        Replace the snapshot.

        Parameters
        ----------
        value : object
            Argument ``value``.
        fetched_at : object
            Argument ``fetched_at``.
        """
        stamp = fetched_at if fetched_at is not None else datetime.now(UTC)
        if stamp.tzinfo is None:
            stamp = stamp.replace(tzinfo=UTC)
        self._entry = TtlEntry(fetched_at=stamp, value=value)

    def age_seconds(self, *, now: datetime | None = None) -> float | None:
        """
        Seconds since last put, or None when empty.

        Parameters
        ----------
        now : datetime | None
            Reference time; defaults to current UTC.

        Returns
        -------
        float | None
            Elapsed seconds since ``put``, or ``None`` when empty.
        """
        if self._entry is None:
            return None
        clock = now if now is not None else datetime.now(UTC)
        return (clock - self._entry.fetched_at).total_seconds()

    def clear(self) -> None:
        """Drop the entry (tests)."""
        self._entry = None
