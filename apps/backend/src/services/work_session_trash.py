"""Trash, purge, export and import for ``tac_work_sessions`` (FR-088, FR-089).

A trashed session keeps ``deleted_at``. The daily purge deletes every
session trashed more than 30 days ago. Empty trash deletes the operator's
trashed sessions now. Export and import use the browser store's format.

[Corpus: api §Work sessions] [Corpus: fr FR-088 FR-089] (session brief TR-12)
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
import os
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import delete, select
from sqlalchemy.exc import SQLAlchemyError

from ..models.work_session import TRASH_RETENTION_DAYS, WorkSessionStatus
from ..models.work_session_transfer import WorkSessionExport, WorkSessionImport
from . import work_session_service as sessions

logger = logging.getLogger(__name__)

PURGE_INTERVAL_ENV = "WORK_SESSION_TRASH_PURGE_INTERVAL_SEC"
DEFAULT_PURGE_INTERVAL_SEC = 86_400


def purge_cutoff(now: datetime | None = None) -> datetime:
    """
    Oldest ``deleted_at`` that the purge keeps.

    Parameters
    ----------
    now : datetime | None
        Current time; UTC now when omitted.

    Returns
    -------
    datetime
        ``now`` minus the trash retention.
    """
    return (now or datetime.now(UTC)) - timedelta(days=TRASH_RETENTION_DAYS)


def purge_expired_trash(now: datetime | None = None) -> int:
    """
    Delete every session, for every operator, trashed before the cutoff.

    Parameters
    ----------
    now : datetime | None
        Current time; UTC now when omitted.

    Returns
    -------
    int
        Sessions deleted.
    """
    try:
        table = sessions._table()
        stmt = delete(table).where(table.c.deleted_at.is_not(None), table.c.deleted_at < purge_cutoff(now))
        with sessions._get_engine().begin() as conn:
            return int(conn.execute(stmt).rowcount or 0)
    except SQLAlchemyError as exc:
        sessions._handle_db_error(exc)


class WorkSessionTrash:
    """
    Owner-scoped trash, export and import.

    Attributes
    ----------
    user_id : str
        Verified JWT subject; every query is limited to it.
    """

    def __init__(self, user_id: str) -> None:
        """
        Scope the operations to one operator.

        Parameters
        ----------
        user_id : str
            Verified JWT subject.
        """
        self.user_id = str(user_id)

    def empty_trash(self) -> int:
        """
        Delete the operator's trashed sessions now.

        Returns
        -------
        int
            Sessions deleted.
        """
        try:
            table = sessions._table()
            stmt = delete(table).where(table.c.user_id == UUID(self.user_id), table.c.deleted_at.is_not(None))
            with sessions._get_engine().begin() as conn:
                return int(conn.execute(stmt).rowcount or 0)
        except SQLAlchemyError as exc:
            sessions._handle_db_error(exc)

    def export_doc(self, now: datetime | None = None) -> WorkSessionExport:
        """
        Every session of the operator, trash included, newest first.

        Parameters
        ----------
        now : datetime | None
            Export time; UTC now when omitted.

        Returns
        -------
        WorkSessionExport
            Export document.
        """
        try:
            table = sessions._table()
            stmt = select(table).where(table.c.user_id == UUID(self.user_id)).order_by(table.c.updated_at.desc())
            with sessions._get_engine().connect() as conn:
                rows = [sessions._parse_row(dict(row)) for row in conn.execute(stmt).mappings()]
        except SQLAlchemyError as exc:
            sessions._handle_db_error(exc)
        return WorkSessionExport(exported_at=now or datetime.now(UTC), sessions=rows)

    def import_doc(self, doc: WorkSessionImport, now: datetime | None = None) -> int:
        """
        Add the sessions of an export file as new sessions of the operator.

        Parameters
        ----------
        doc : WorkSessionImport
            Validated import file.
        now : datetime | None
            Import time; UTC now when omitted.

        Returns
        -------
        int
            Sessions added.
        """
        stamp = now or datetime.now(UTC)
        values = [self._row_values(row.model_dump(), stamp) for row in doc.sessions]
        if not values:
            return 0
        try:
            table = sessions._table()
            with sessions._get_engine().begin() as conn:
                conn.execute(table.insert(), values)
        except SQLAlchemyError as exc:
            sessions._handle_db_error(exc)
        return len(values)

    def _row_values(self, row: dict[str, Any], stamp: datetime) -> dict[str, Any]:
        """
        Column values for one imported session (new id, this owner).

        Parameters
        ----------
        row : dict[str, Any]
            Validated session from the import file.
        stamp : datetime
            Created and updated time to store.

        Returns
        -------
        dict[str, Any]
            Values for the insert.
        """
        status = row["status"]
        # One WIP per operator: an imported WIP is stored as a draft.
        if status == WorkSessionStatus.WIP:
            status = WorkSessionStatus.DRAFT
        return {
            **row,
            "id": uuid4(),
            "user_id": UUID(self.user_id),
            "product": row["product"].value,
            "status": status.value,
            "pending_files": [],
            "created_at": stamp,
            "updated_at": stamp,
        }


def purge_interval_seconds() -> int:
    """
    Seconds between purges; 0 turns the purge off.

    Returns
    -------
    int
        Interval from ``WORK_SESSION_TRASH_PURGE_INTERVAL_SEC`` (default one day).
    """
    raw = (os.getenv(PURGE_INTERVAL_ENV) or "").strip().lower()
    if raw in {"0", "false", "off"}:
        return 0
    try:
        return max(60, int(raw)) if raw else DEFAULT_PURGE_INTERVAL_SEC
    except ValueError:
        return DEFAULT_PURGE_INTERVAL_SEC


async def purge_loop(stop: asyncio.Event, interval: int) -> None:
    """
    Purge expired trash now, then once per interval until stopped.

    Parameters
    ----------
    stop : asyncio.Event
        Set to end the loop.
    interval : int
        Seconds between purges.
    """
    while not stop.is_set():
        try:
            purged = await asyncio.to_thread(purge_expired_trash)
            logger.info("work_session_trash: purged %s sessions older than %s days", purged, TRASH_RETENTION_DAYS)
        except Exception as exc:
            logger.warning("work_session_trash: purge skipped (%s)", getattr(exc, "detail", exc))
        with contextlib.suppress(TimeoutError):
            await asyncio.wait_for(stop.wait(), timeout=interval)


def start_trash_purge() -> tuple[asyncio.Event, asyncio.Task[None]] | None:
    """
    Start the daily purge, unless the interval is 0.

    Returns
    -------
    tuple[asyncio.Event, asyncio.Task[None]] | None
        Stop event and task, or None when the purge is off.
    """
    interval = purge_interval_seconds()
    if interval == 0:
        return None
    stop = asyncio.Event()
    return stop, asyncio.create_task(purge_loop(stop, interval), name="work-session-trash-purge")


async def stop_trash_purge(handle: tuple[asyncio.Event, asyncio.Task[None]] | None) -> None:
    """
    Stop the purge started by :func:`start_trash_purge`.

    Parameters
    ----------
    handle : tuple[asyncio.Event, asyncio.Task[None]] | None
        Value returned by ``start_trash_purge``.
    """
    if handle is None:
        return
    stop, task = handle
    stop.set()
    try:
        await asyncio.wait_for(task, timeout=5.0)
    except TimeoutError:
        task.cancel()
    except Exception:
        logger.exception("work_session_trash: purge task ended with an error")
