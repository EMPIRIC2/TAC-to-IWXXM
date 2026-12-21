"""Consent, usage-event, and error-report storage on DO Postgres (TR-17 / FR-100).

Tables come from migration ``20261218_0014``. Consent rows are append-only:
the newest row per ``client_id`` (by ``recorded_at``, then ``seq``) is the
current choice. Tables are reflected once under a lock.
"""

from __future__ import annotations

import os
import threading
from collections.abc import Iterable, Mapping
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import Connection, MetaData, RowMapping, Table, create_engine, delete, insert, select
from sqlalchemy.engine import Engine
from sqlalchemy.pool import NullPool

from .api_key_store import _sync_database_url

CONSENT_TABLE = "privacy_consent_records"
EVENTS_TABLE = "usage_events"
ERRORS_TABLE = "error_reports"
DEFAULT_POLICY_VERSION = "2026-12-18"
EXPORT_CAP = 5000

HIDDEN_COLUMNS = ("id", "seq")

_engine: Engine | None = None
_tables: dict[str, Table] = {}
_metadata = MetaData()
_lock = threading.Lock()


class PrivacyStoreUnavailableError(RuntimeError):
    """
    ``DATABASE_URL`` is unset, so the privacy store cannot run.

    Attributes
    ----------
    args : tuple
        Message naming the missing setting.
    """


def get_engine() -> Engine:
    """
    Lazy process-wide engine for the privacy tables.

    Returns
    -------
    Engine
        Shared engine.

    Raises
    ------
    PrivacyStoreUnavailableError
        When ``DATABASE_URL`` is unset.
    """
    global _engine
    url = _sync_database_url()
    if url is None:
        msg = "DATABASE_URL required for the privacy store"
        raise PrivacyStoreUnavailableError(msg)
    if _engine is None:
        _engine = create_engine(url, pool_pre_ping=True)
    return _engine


def table(name: str) -> Table:
    """
    Reflect one table once (thread-safe).

    Concurrent first use after a reload must not see a half-built table, so
    reflection runs under a lock with a second check inside it. Reflection
    uses its own unpooled connection: callers that wait on the lock may hold
    every pooled connection, so borrowing from the pool could time out.

    Parameters
    ----------
    name : str
        Table name.

    Returns
    -------
    Table
        SQLAlchemy table.
    """
    found = _tables.get(name)
    if found is not None:
        return found
    engine = get_engine()
    with _lock:
        found = _tables.get(name)
        if found is None:
            reflector = create_engine(engine.url, poolclass=NullPool)
            try:
                found = Table(name, _metadata, autoload_with=reflector)
            finally:
                reflector.dispose()
            _tables[name] = found
    return found


def reset_privacy_store_for_tests() -> None:
    """
    Clear the cached engine and tables (unit tests).
    """
    global _engine
    if _engine is not None:
        _engine.dispose()
    _engine = None
    _tables.clear()
    _metadata.clear()


def policy_version() -> str:
    """
    Privacy policy version stamped on consent rows.

    Returns
    -------
    str
        ``PRIVACY_POLICY_VERSION`` or the default.
    """
    return (os.environ.get("PRIVACY_POLICY_VERSION") or "").strip() or DEFAULT_POLICY_VERSION


def retention_days() -> int | None:
    """
    Retention period for usage events and error reports.

    Returns
    -------
    int or None
        ``PRIVACY_RETENTION_DAYS`` when set to a positive integer; None when
        unset or invalid (the operator has not chosen a period yet).
    """
    raw = (os.environ.get("PRIVACY_RETENTION_DAYS") or "").strip()
    if not raw.isdigit() or int(raw) <= 0:
        return None
    return int(raw)


def _json_value(value: object) -> object:
    """
    Convert one DB value to a JSON-safe value.

    Parameters
    ----------
    value : object
        Column value.

    Returns
    -------
    object
        UUID as str, datetime as ISO-8601 UTC ``Z``, other values unchanged.
    """
    if isinstance(value, UUID):
        return str(value)
    if isinstance(value, datetime):
        aware = value if value.tzinfo is not None else value.replace(tzinfo=UTC)
        return aware.astimezone(UTC).isoformat().replace("+00:00", "Z")
    return value


def _row_dict(row: RowMapping, *, drop: Iterable[str] = HIDDEN_COLUMNS) -> dict[str, Any]:
    """
    Convert one row mapping to JSON-safe output.

    Parameters
    ----------
    row : RowMapping
        Row mapping.
    drop : iterable of str, optional
        Columns left out.

    Returns
    -------
    dict
        JSON-safe row.
    """
    skip = set(drop)
    return {key: _json_value(value) for key, value in row.items() if key not in skip}


def _insert_consent(
    conn: Connection,
    client_id: UUID,
    *,
    analytics: bool,
    error_reports: bool,
    source: str,
    dnt: bool,
) -> dict[str, Any]:
    """
    Append one consent row on an open connection.

    Parameters
    ----------
    conn : Connection
        Open transaction.
    client_id : UUID
        Browser id.
    analytics : bool
        Analytics allowed.
    error_reports : bool
        Error reports allowed.
    source : str
        ``banner``, ``privacy_page``, or ``delete``.
    dnt : bool
        Do Not Track / GPC seen.

    Returns
    -------
    dict
        Stored record (JSON-safe).
    """
    consent = table(CONSENT_TABLE)
    row = (
        conn.execute(
            insert(consent)
            .values(
                client_id=client_id,
                analytics=analytics,
                error_reports=error_reports,
                source=source,
                dnt=dnt,
                policy_version=policy_version(),
            )
            .returning(*[c for c in consent.c if c.name not in HIDDEN_COLUMNS])
        )
        .mappings()
        .one()
    )
    return _row_dict(row)


def record_consent(
    client_id: UUID,
    *,
    analytics: bool,
    error_reports: bool,
    source: str,
    dnt: bool = False,
) -> dict[str, Any]:
    """
    Append a consent choice.

    Parameters
    ----------
    client_id : UUID
        Browser id.
    analytics : bool
        Analytics allowed.
    error_reports : bool
        Error reports allowed.
    source : str
        ``banner``, ``privacy_page``, or ``delete``.
    dnt : bool, optional
        Do Not Track / GPC seen.

    Returns
    -------
    dict
        Stored record.
    """
    with get_engine().begin() as conn:
        return _insert_consent(
            conn,
            client_id,
            analytics=analytics,
            error_reports=error_reports,
            source=source,
            dnt=dnt,
        )


def latest_consent(client_id: UUID) -> dict[str, Any] | None:
    """
    Newest consent row for a client.

    Parameters
    ----------
    client_id : UUID
        Browser id.

    Returns
    -------
    dict or None
        Current choice, or None when the client never chose.
    """
    consent = table(CONSENT_TABLE)
    stmt = (
        select(*[c for c in consent.c if c.name not in HIDDEN_COLUMNS])
        .where(consent.c.client_id == client_id)
        .order_by(consent.c.recorded_at.desc(), consent.c.seq.desc())
        .limit(1)
    )
    with get_engine().connect() as conn:
        row = conn.execute(stmt).mappings().one_or_none()
    return None if row is None else _row_dict(row)


def insert_usage_events(client_id: UUID, events: Iterable[Mapping[str, Any]]) -> int:
    """
    Store a batch of validated usage events.

    Parameters
    ----------
    client_id : UUID
        Browser id.
    events : iterable of Mapping
        Validated event fields.

    Returns
    -------
    int
        Number stored.
    """
    rows = [{**event, "client_id": client_id} for event in events]
    with get_engine().begin() as conn:
        conn.execute(insert(table(EVENTS_TABLE)), rows)
    return len(rows)


def insert_error_report(client_id: UUID, report: Mapping[str, Any]) -> None:
    """
    Store one scrubbed error report.

    Parameters
    ----------
    client_id : UUID
        Browser id.
    report : Mapping
        Scrubbed report fields.
    """
    with get_engine().begin() as conn:
        conn.execute(insert(table(ERRORS_TABLE)).values(**report, client_id=client_id))


def _client_rows(conn: Connection, name: str, client_id: UUID, cap: int) -> tuple[list[dict[str, Any]], bool]:
    """
    Newest-first rows of one table for a client.

    Parameters
    ----------
    conn : Connection
        Open connection.
    name : str
        Table name.
    client_id : UUID
        Browser id.
    cap : int
        Max rows returned.

    Returns
    -------
    tuple
        ``(rows, truncated)``.
    """
    tbl = table(name)
    consent = name == CONSENT_TABLE
    order = (tbl.c.recorded_at.desc(), tbl.c.seq.desc()) if consent else (tbl.c.occurred_at.desc(),)
    stmt = select(tbl).where(tbl.c.client_id == client_id).order_by(*order).limit(cap + 1)
    rows = conn.execute(stmt).mappings().all()
    return [_row_dict(r, drop=(*HIDDEN_COLUMNS, "client_id")) for r in rows[:cap]], len(rows) > cap


def export_client_data(client_id: UUID, *, cap: int = EXPORT_CAP) -> dict[str, Any]:
    """
    Everything stored for one client, newest first.

    Parameters
    ----------
    client_id : UUID
        Browser id.
    cap : int, optional
        Max rows per list.

    Returns
    -------
    dict
        Export payload with a ``truncated`` flag.
    """
    out: dict[str, Any] = {"client_id": str(client_id), "exported_at": _json_value(datetime.now(UTC))}
    truncated = False
    with get_engine().connect() as conn:
        for key, name in (
            ("consent_history", CONSENT_TABLE),
            ("usage_events", EVENTS_TABLE),
            ("error_reports", ERRORS_TABLE),
        ):
            rows, cut = _client_rows(conn, name, client_id, cap)
            out[key] = rows
            truncated = truncated or cut
    out["truncated"] = truncated
    return out


def delete_client_rows(conn: Connection, client_id: UUID) -> dict[str, Any]:
    """
    Delete a client's events and reports, then record consent withdrawal.

    The ``delete`` consent row is written only when the client already has a
    consent row, so a delete for an unknown id stores nothing.

    Parameters
    ----------
    conn : Connection
        Open transaction.
    client_id : UUID
        Browser id.

    Returns
    -------
    dict
        Deleted counts and the new consent record (None when none was written).
    """
    events = table(EVENTS_TABLE)
    errors = table(ERRORS_TABLE)
    consent_tbl = table(CONSENT_TABLE)
    deleted_events = conn.execute(delete(events).where(events.c.client_id == client_id)).rowcount
    deleted_errors = conn.execute(delete(errors).where(errors.c.client_id == client_id)).rowcount
    known = conn.execute(select(consent_tbl.c.client_id).where(consent_tbl.c.client_id == client_id).limit(1)).first()
    consent = None
    if known is not None:
        consent = _insert_consent(conn, client_id, analytics=False, error_reports=False, source="delete", dnt=False)
    return {
        "deleted_usage_events": int(deleted_events),
        "deleted_error_reports": int(deleted_errors),
        "consent": consent,
    }


def delete_client_data(client_id: UUID) -> dict[str, Any]:
    """
    Delete a client's data in one transaction.

    Parameters
    ----------
    client_id : UUID
        Browser id.

    Returns
    -------
    dict
        Deleted counts and the new consent record (None when none was written).
    """
    with get_engine().begin() as conn:
        return delete_client_rows(conn, client_id)


def purge_expired(now: datetime, retention_days: int | None) -> dict[str, int]:
    """
    Delete usage events and error reports older than the retention period.

    When ``retention_days`` is None nothing is purged: the operator has not
    set ``PRIVACY_RETENTION_DAYS`` yet, so no period applies. Consent history
    is kept. There is no scheduler; call this from a job or a shell, e.g.
    ``purge_expired(datetime.now(UTC), retention_days())``.

    Parameters
    ----------
    now : datetime
        Reference time (timezone-aware).
    retention_days : int or None
        Days to keep; None purges nothing.

    Returns
    -------
    dict
        Deleted counts per table.
    """
    if retention_days is None:
        return {EVENTS_TABLE: 0, ERRORS_TABLE: 0}
    cutoff = now - timedelta(days=retention_days)
    counts: dict[str, int] = {}
    with get_engine().begin() as conn:
        for name in (EVENTS_TABLE, ERRORS_TABLE):
            tbl = table(name)
            result = conn.execute(delete(tbl).where(tbl.c.occurred_at < cutoff))
            counts[name] = int(result.rowcount)
    return counts
