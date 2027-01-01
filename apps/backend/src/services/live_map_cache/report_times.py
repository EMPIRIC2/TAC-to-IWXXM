"""Times of a stored report: when it was received, how it is written, and when it is too old.

``received_at`` records when this app first stored a report (FR-090, D-027,
migration ``20261218_0040``). [Corpus: fr FR-090..FR-097] [Corpus: tech-spec TR-13..TR-16]
"""

from __future__ import annotations

import datetime as _dt
from datetime import UTC, datetime, timedelta

RETENTION_HOURS = 24


def _utc_now() -> datetime:
    """UTC clock for the 24-hour retention window (tests may replace this).

    Returns
    -------
    datetime
        Current UTC time.
    """
    return datetime.now(UTC)


def received_now() -> datetime:
    """UTC time to record as ``received_at`` for a newly stored report.

    Returns
    -------
    datetime
        Current UTC time from :func:`_utc_now`.

    Examples
    --------
    >>> received_now().tzinfo is UTC
    True
    """
    return _utc_now()


def received_text(value: object) -> str | None:
    """Return a stored ``received_at`` value as UTC ISO text.

    SQLite gives back a naive time; it was written as UTC, so it is read as UTC.
    The type check uses the stdlib class because tests may swap ``datetime``.

    Parameters
    ----------
    value : object
        Column value from a query row.

    Returns
    -------
    str | None
        ISO text with a ``+00:00`` offset, or None when the value is unknown.

    Examples
    --------
    >>> received_text(value=_dt.datetime(2026, 10, 3, 12, 0))
    '2026-10-03T12:00:00+00:00'
    >>> received_text(value=None) is None
    True
    """
    if not isinstance(value, _dt.datetime):
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)
    return value.astimezone(UTC).isoformat()


def retention_cutoff(*, now: datetime | None = None) -> datetime:
    """Earliest ``observed_at`` still kept for pull, store, and share.

    Parameters
    ----------
    now : datetime | None
        Clock. Default is ``_utc_now()``.

    Returns
    -------
    datetime
        UTC cutoff (exclusive of older stamps).

    Examples
    --------
    >>> retention_cutoff(now=datetime(2026, 10, 3, 12, 0, tzinfo=UTC)).isoformat()
    '2026-10-02T12:00:00+00:00'
    """
    clock = now if now is not None else _utc_now()
    if clock.tzinfo is None:
        raise ValueError("now needs a timezone")
    return clock.astimezone(UTC) - timedelta(hours=RETENTION_HOURS)


def utc_text(value: datetime) -> str:
    """Write a timezone-aware time as UTC text, so that text order is time order.

    Parameters
    ----------
    value : datetime
        Observation time.

    Returns
    -------
    str
        UTC ISO text.

    Examples
    --------
    >>> utc_text(value=datetime.fromisoformat("2026-10-03T14:00:00+02:00"))
    '2026-10-03T12:00:00+00:00'
    """
    if value.tzinfo is None:
        raise ValueError("observed_at needs a timezone")
    return value.astimezone(UTC).isoformat()
