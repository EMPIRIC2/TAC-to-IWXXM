"""Delete a signed-in account: work sessions plus the Auth user (TR-18 / FR-098).

Order: one DB transaction deletes the rows, then calls the Auth Admin API
inside that transaction. When the Admin API fails the transaction rolls
back, so nothing is deleted and the caller can retry. When the Admin API
succeeds but the commit then fails, the Auth user is gone and the rows are
left; that case is logged (user id only) for an operator to clean up.
"""

from __future__ import annotations

import logging
import threading
from collections.abc import Callable
from uuid import UUID

import httpx
from sqlalchemy import MetaData, Table, create_engine, delete
from sqlalchemy.engine import Engine
from sqlalchemy.pool import NullPool

from .api_key_store import _sync_database_url

logger = logging.getLogger(__name__)

WORK_SESSIONS_TABLE = "tac_work_sessions"
ADMIN_TIMEOUT_SECONDS = 10.0

_engine: Engine | None = None
_sessions: Table | None = None
_lock = threading.Lock()


class AccountStoreUnavailableError(RuntimeError):
    """
    ``DATABASE_URL`` is unset, so saved work sessions cannot be deleted.

    Attributes
    ----------
    args : tuple
        Message naming the missing setting.
    """


def get_engine() -> Engine:
    """
    Return the process engine and create it on first use.

    Returns
    -------
    Engine
        Shared engine.

    Raises
    ------
    AccountStoreUnavailableError
        When ``DATABASE_URL`` is unset.
    """
    global _engine
    url = _sync_database_url()
    if url is None:
        msg = "DATABASE_URL required to delete an account"
        raise AccountStoreUnavailableError(msg)
    if _engine is None:
        _engine = create_engine(url, pool_pre_ping=True)
    return _engine


def sessions_table() -> Table:
    """
    Reflect the work-session table once (thread-safe).

    Reflection runs under a lock on its own unpooled connection: callers that
    wait may hold every pooled connection, so borrowing one could time out.

    Returns
    -------
    Table
        SQLAlchemy table.
    """
    global _sessions
    engine = get_engine()
    with _lock:
        if _sessions is None:
            reflector = create_engine(engine.url, poolclass=NullPool)
            try:
                _sessions = Table(WORK_SESSIONS_TABLE, MetaData(), autoload_with=reflector)
            finally:
                reflector.dispose()
    return _sessions


def reset_account_store_for_tests() -> None:
    """
    Clear the cached engine and table (unit tests).
    """
    global _engine, _sessions
    if _engine is not None:
        _engine.dispose()
    _engine = None
    _sessions = None


class AuthDeleteFailedError(RuntimeError):
    """
    The Auth Admin API did not delete the user.

    Attributes
    ----------
    args : tuple
        Message with the HTTP status or the network error (no token, no email).
    """


def admin_delete_auth_user(user_id: UUID, *, supabase_url: str, secret_key: str) -> None:
    """
    Delete one Auth user through the Supabase Admin API.

    A 404 counts as success: the user is already gone.

    Parameters
    ----------
    user_id : UUID
        Auth user id (JWT ``sub``).
    supabase_url : str
        Supabase project URL.
    secret_key : str
        Server secret (service-role) key.

    Raises
    ------
    AuthDeleteFailedError
        On a transport error or a non-2xx, non-404 status.
    """
    url = f"{supabase_url.rstrip('/')}/auth/v1/admin/users/{user_id}"
    headers = {"apikey": secret_key, "Authorization": f"Bearer {secret_key}"}
    try:
        response = httpx.delete(url, headers=headers, timeout=ADMIN_TIMEOUT_SECONDS)
    except httpx.HTTPError as exc:
        msg = "Auth Admin API unreachable"
        raise AuthDeleteFailedError(msg) from exc
    if response.status_code == 404 or response.is_success:
        return
    msg = f"Auth Admin API returned {response.status_code}"
    raise AuthDeleteFailedError(msg)


def delete_account(user_id: UUID, *, delete_auth_user: Callable[[], None]) -> int:
    """
    Delete the user's work sessions, then the Auth user.

    Parameters
    ----------
    user_id : UUID
        Auth user id (JWT ``sub``).
    delete_auth_user : callable
        Deletes the Auth user; raising rolls back the row deletes.

    Returns
    -------
    int
        Work sessions deleted.
    """
    engine = get_engine()
    sessions = sessions_table()
    auth_deleted = False
    try:
        with engine.begin() as conn:
            result = conn.execute(delete(sessions).where(sessions.c.user_id == user_id))
            delete_auth_user()
            auth_deleted = True
    except Exception:
        if auth_deleted:
            logger.exception("Auth user %s deleted but row delete did not commit", user_id)
        raise
    return int(result.rowcount)
