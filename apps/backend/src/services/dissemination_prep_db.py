"""Tables and engine for dissemination preparation and WIS2 setup (FR-096, FR-097).

The tables mirror migration ``20261218_0042_dissemination_prep_wis2`` one to one
(names, types, lengths, constraints). Rows are per operator (``user_id`` is the
Auth ``sub`` claim). Nothing here sends a bulletin, and no WIS2 credential column
exists until a transport does [Corpus: dissemination-posture] [Corpus: tech-spec TR-13..TR-16].

When ``DATABASE_URL`` is unset the module uses one shared SQLite in-memory
database (``StaticPool``) and creates the tables, the same way
``live_map_cache_part_1`` does. On Postgres, Alembic owns the schema.
"""

from __future__ import annotations

from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import (
    JSON,
    TIMESTAMP,
    CheckConstraint,
    Column,
    Connection,
    Engine,
    Index,
    MetaData,
    String,
    Table,
    Text,
    Uuid,
    create_engine,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.pool import StaticPool

from .station_health_postgres_url import sync_database_url

metadata = MetaData()


def _stamp(name: str) -> Column[datetime]:
    """Return a NOT NULL timestamptz column that defaults to now().

    Parameters
    ----------
    name : str
        Column name.

    Returns
    -------
    Column[datetime]
        Column definition.
    """
    return Column(name, TIMESTAMP(timezone=True), nullable=False, server_default=func.now())


station_defaults = Table(
    "dissemination_station_defaults",
    metadata,
    Column("user_id", Text, primary_key=True),
    Column("icao", String(4), primary_key=True),
    Column("metar_ttaaii", String(6), nullable=True),
    Column("taf_ttaaii", String(6), nullable=True),
    Column("cccc", String(4), nullable=True),
    _stamp("updated_at"),
)

contacts = Table(
    "dissemination_contacts",
    metadata,
    Column("id", Uuid(as_uuid=True), primary_key=True),
    Column("user_id", Text, nullable=False),
    Column("name", String(80), nullable=False),
    Column("channel", String(8), nullable=False),
    Column("address", String(320), nullable=False),
    Column("products", JSON, nullable=False),
    Column("last_sent_at", TIMESTAMP(timezone=True), nullable=True),
    _stamp("created_at"),
    _stamp("updated_at"),
    CheckConstraint(
        "channel IN ('edis', 'wis2', 'email', 'amhs')",
        name="ck_dissemination_contacts_channel",
    ),
    Index("ix_dissemination_contacts_user", "user_id"),
)

drafts = Table(
    "dissemination_drafts",
    metadata,
    Column("id", Uuid(as_uuid=True), primary_key=True),
    Column("user_id", Text, nullable=False),
    Column("title", String(120), nullable=False, server_default=""),
    Column("payload", JSON, nullable=False),
    _stamp("created_at"),
    _stamp("updated_at"),
    Index("ix_dissemination_drafts_user", "user_id"),
)

wis2_setups = Table(
    "wis2_setups",
    metadata,
    Column("user_id", Text, primary_key=True),
    Column("centre_name", String(120), nullable=False, server_default=""),
    Column("country", String(80), nullable=False, server_default=""),
    Column("centre_id", String(64), nullable=False, server_default=""),
    Column("contact_email", String(320), nullable=False, server_default=""),
    Column("publish", JSON, nullable=False),
    Column("catalogue", JSON, nullable=False),
    _stamp("updated_at"),
)


def engine_for_url(url: str | None) -> Engine:
    """Open the database at ``url``, or a shared in-memory SQLite database.

    Parameters
    ----------
    url : str | None
        Database URL (any Postgres driver prefix), or ``None`` for memory.

    Returns
    -------
    Engine
        Synchronous SQLAlchemy engine.
    """
    raw = sync_database_url(url or "")
    if raw is None:
        engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        metadata.create_all(engine)
        return engine
    return create_engine(raw, pool_pre_ping=True)


class EngineHolder:
    """Lazy process-wide engine (one per process).

    Attributes
    ----------
    engine : Engine | None
        Engine opened on first use.
    """

    engine: Engine | None = None


def prep_engine() -> Engine:
    """FastAPI dependency: the dissemination preparation engine.

    Opens ``DATABASE_URL`` on first use (SQLite memory when unset). Tests
    override this dependency with their own engine.

    Returns
    -------
    Engine
        Shared engine.
    """
    if EngineHolder.engine is None:
        EngineHolder.engine = engine_for_url(sync_database_url())
    return EngineHolder.engine


def utc_now() -> datetime:
    """Return the current UTC time.

    Returns
    -------
    datetime
        Timezone-aware UTC time.
    """
    return datetime.now(UTC)


def iso(value: datetime | None) -> str | None:
    """Format a stored timestamp as ISO 8601 UTC (SQLite returns naive values).

    Parameters
    ----------
    value : datetime | None
        Stored timestamp.

    Returns
    -------
    str | None
        ISO text, or ``None`` when ``value`` is ``None``.
    """
    if value is None:
        return None
    aware = value if value.tzinfo is not None else value.replace(tzinfo=UTC)
    return aware.astimezone(UTC).isoformat().replace("+00:00", "Z")


def as_uuid(value: object) -> UUID:
    """Return ``value`` as a UUID (drivers may hand back text).

    Parameters
    ----------
    value : object
        UUID or its text form.

    Returns
    -------
    UUID
        Parsed UUID.
    """
    return value if isinstance(value, UUID) else UUID(str(value))


def lock_user(conn: Connection, user_id: str) -> None:
    """Serialise one user's count-then-insert for the rest of the transaction.

    On Postgres this takes ``pg_advisory_xact_lock(hashtext(user_id))``, so
    parallel requests of one user cannot pass a per-user limit. SQLite runs
    one writer at a time and needs nothing.

    Parameters
    ----------
    conn : Connection
        Connection inside a transaction.
    user_id : str
        Owner.
    """
    if conn.dialect.name == "postgresql":
        conn.execute(text("SELECT pg_advisory_xact_lock(hashtext(:user))"), {"user": user_id})


def upsert(
    conn: Connection,
    table: Table,
    *,
    keys: tuple[str, ...],
    values: dict[str, object],
    changes: dict[str, object],
) -> None:
    """Insert a row, or change it when its key exists (``INSERT ... ON CONFLICT DO UPDATE``).

    Parameters
    ----------
    conn : Connection
        Connection inside a transaction.
    table : Table
        Target table.
    keys : tuple[str, ...]
        Primary key column names.
    values : dict[str, object]
        Full row for a new insert.
    changes : dict[str, object]
        Columns to set when the row exists (never empty).
    """
    builder = pg_insert if conn.dialect.name == "postgresql" else sqlite_insert
    stmt = builder(table).values(**values).on_conflict_do_update(index_elements=list(keys), set_=changes)
    conn.execute(stmt)


__all__ = [
    "EngineHolder",
    "as_uuid",
    "contacts",
    "drafts",
    "engine_for_url",
    "iso",
    "lock_user",
    "metadata",
    "prep_engine",
    "station_defaults",
    "upsert",
    "utc_now",
    "wis2_setups",
]
