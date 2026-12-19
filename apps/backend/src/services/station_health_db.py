"""Tables and engine for station schedules and incidents (FR-094, FR-095).

The tables mirror migration ``20261218_0041`` (names, types, lengths and
checks). The engine uses ``DATABASE_URL`` (normalised to psycopg). Without it
the process uses one shared SQLite in-memory database and creates the tables.
[Corpus: fr FR-094] [Corpus: fr FR-095] [Corpus: tech-spec TR-13..TR-16]
"""

from __future__ import annotations

from datetime import UTC, datetime
from threading import Lock

from sqlalchemy import (
    JSON,
    TIMESTAMP,
    CheckConstraint,
    Column,
    Engine,
    Index,
    MetaData,
    SmallInteger,
    String,
    Table,
    Text,
    Uuid,
    create_engine,
    func,
)
from sqlalchemy.pool import StaticPool

from src.services.station_health_postgres_url import sync_database_url

metadata = MetaData()

station_report_schedules = Table(
    "station_report_schedules",
    metadata,
    Column("icao", String(4), primary_key=True),
    Column("metar_interval_minutes", SmallInteger(), nullable=False),
    Column("operating", String(1), nullable=False),
    Column("operating_hours_utc", JSON(), nullable=True),
    Column("taf_type_hours", SmallInteger(), nullable=True),
    Column("updated_by", Text(), nullable=False),
    Column("created_at", TIMESTAMP(timezone=True), nullable=False, server_default=func.now()),
    Column("updated_at", TIMESTAMP(timezone=True), nullable=False, server_default=func.now()),
    CheckConstraint("metar_interval_minutes IN (30, 60)", name="ck_station_report_schedules_interval"),
    CheckConstraint("operating IN ('F', 'P')", name="ck_station_report_schedules_operating"),
    CheckConstraint(
        "taf_type_hours IS NULL OR taf_type_hours IN (9, 24, 30)",
        name="ck_station_report_schedules_taf",
    ),
)

station_incidents = Table(
    "station_incidents",
    metadata,
    Column("id", Uuid(as_uuid=True), primary_key=True),
    Column("icao", String(4), nullable=False),
    Column("metric", String(40), nullable=False),
    Column("title", String(160), nullable=False),
    Column("detail", Text(), nullable=False, server_default=""),
    Column("corrective_action", Text(), nullable=False, server_default=""),
    Column("status", String(8), nullable=False, server_default="open"),
    Column("opened_by", Text(), nullable=False),
    Column("opened_at", TIMESTAMP(timezone=True), nullable=False, server_default=func.now()),
    Column("closed_by", Text(), nullable=True),
    Column("closed_at", TIMESTAMP(timezone=True), nullable=True),
    Column("updated_at", TIMESTAMP(timezone=True), nullable=False, server_default=func.now()),
    CheckConstraint("status IN ('open', 'closed')", name="ck_station_incidents_status"),
    Index("ix_station_incidents_status_opened", "status", "opened_at"),
    Index("ix_station_incidents_icao", "icao"),
)

_lock = Lock()
_engine: Engine | None = None
_engine_url: str | None = None


def utc_now() -> datetime:
    """
    Return the current UTC time (tests may replace this).

    Returns
    -------
    datetime
        Aware UTC time.
    """
    return datetime.now(UTC)


def as_utc(value: datetime | None) -> datetime | None:
    """
    Make a stored timestamp aware UTC (SQLite returns naive values).

    Parameters
    ----------
    value : datetime | None
        Stored timestamp.

    Returns
    -------
    datetime | None
        Aware UTC timestamp, or ``None``.
    """
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def _new_engine(url: str | None) -> Engine:
    """
    Create the engine for ``url``, or a shared SQLite memory engine.

    Parameters
    ----------
    url : str | None
        Sync SQLAlchemy URL, or ``None``.

    Returns
    -------
    Engine
        New engine (tables created on SQLite).
    """
    if not url:
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        metadata.create_all(engine)
        return engine
    return create_engine(url, pool_pre_ping=True)


def get_engine() -> Engine:
    """
    Return the cached engine for the current ``DATABASE_URL``.

    Returns
    -------
    Engine
        Engine for schedules and incidents.
    """
    global _engine, _engine_url
    url = sync_database_url()
    with _lock:
        if _engine is None or url != _engine_url:
            if _engine is not None:
                _engine.dispose()
            _engine = _new_engine(url)
            _engine_url = url
        return _engine


def reset_engine() -> None:
    """Dispose the cached engine so the next call opens a fresh one (tests)."""
    global _engine, _engine_url
    with _lock:
        if _engine is not None:
            _engine.dispose()
        _engine = None
        _engine_url = None


__all__ = [
    "as_utc",
    "get_engine",
    "metadata",
    "reset_engine",
    "station_incidents",
    "station_report_schedules",
    "utc_now",
]
