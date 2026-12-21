"""Response shapes for ``GET /api/v1/live-feed`` (FR-090, D-027).

The Live feed reads the latest 15-minute live-map evaluation snapshot. It
does not start any new ingest. [Corpus: api] [Corpus: fr FR-090..FR-097]
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

FeedResult = Literal["ok", "warn", "err"]
DelayBasis = Literal["observation", "validity"]


class LiveFeedLastHour(BaseModel):
    """Totals for the 60 minutes before the snapshot time.

    The totals count rows in the snapshot, which keeps at most 500 reports;
    ``capped`` says the snapshot hit that cap, so the real totals are at
    least these numbers.

    Attributes
    ----------
    reports : int
        Reports in the last hour.
    stations : int
        Distinct stations in the last hour.
    errors : int
        Reports that were not converted.
    warnings : int
        Reports converted with at least one warning.
    late : int
        Reports received late.
    capped : bool
        True when the snapshot holds the maximum of 500 reports.
    """

    model_config = ConfigDict(extra="forbid")

    reports: int = Field(ge=0)
    stations: int = Field(ge=0)
    errors: int = Field(ge=0)
    warnings: int = Field(ge=0)
    late: int = Field(ge=0)
    capped: bool


class LiveFeedCounts(BaseModel):
    """Tab counts over rows that match ``q``, ``product`` and ``station``.

    Attributes
    ----------
    all : int
        Matching rows before the result filter.
    err : int
        Matching rows that were not converted.
    warn : int
        Matching rows converted with warnings.
    late : int
        Matching rows received late.
    """

    model_config = ConfigDict(extra="forbid")

    all: int = Field(ge=0)
    err: int = Field(ge=0)
    warn: int = Field(ge=0)
    late: int = Field(ge=0)


class LiveFeedItem(BaseModel):
    """One report row in the feed.

    Attributes
    ----------
    id : str
        Stable row id (hash of station, product, observation time and TAC).
    time : str
        Receive time, or observation time when the receive time is unknown.
    observed_at : str
        Observation or issue time of the report.
    received_at : str | None
        When this app first stored the report, when known.
    station : str
        Station or place id.
    place : str | None
        Station name and country, when known.
    product : str
        Product in upper case, such as ``METAR``.
    tac : str
        Report text.
    result : str
        ``ok``, ``warn`` or ``err``.
    warning_count : int
        Number of warnings for a ``warn`` row.
    late : bool | None
        True when received late; None when it cannot be told.
    delay_minutes : int | None
        Minutes after observation (METAR, SPECI) or after validity start (TAF).
    delay_basis : str | None
        ``observation`` or ``validity``.
    issues : list[str]
        First five issue notes.
    """

    model_config = ConfigDict(extra="forbid")

    id: str
    time: str
    observed_at: str
    received_at: str | None
    station: str
    place: str | None
    product: str
    tac: str
    result: FeedResult
    warning_count: int = Field(ge=0)
    late: bool | None
    delay_minutes: int | None
    delay_basis: DelayBasis | None
    issues: list[str]


class LiveFeedResponse(BaseModel):
    """Body of ``GET /api/v1/live-feed``.

    Attributes
    ----------
    computed_at : str | None
        Snapshot time, or None before the first snapshot.
    age_seconds : int | None
        Seconds since the snapshot time.
    interval_seconds : int
        Seconds between snapshots.
    stale : bool
        True with no snapshot, or when it is older than two intervals.
    retention_hours : int
        Hours of reports the live-map cache keeps.
    last_hour : LiveFeedLastHour
        Totals for the hour before the snapshot.
    counts : LiveFeedCounts
        Tab counts (result filter not applied).
    total : int
        Rows after every filter.
    items : list[LiveFeedItem]
        One page of rows, newest first.
    """

    model_config = ConfigDict(extra="forbid")

    computed_at: str | None
    age_seconds: int | None
    interval_seconds: int
    stale: bool
    retention_hours: int
    last_hour: LiveFeedLastHour
    counts: LiveFeedCounts
    total: int = Field(ge=0)
    items: list[LiveFeedItem]
