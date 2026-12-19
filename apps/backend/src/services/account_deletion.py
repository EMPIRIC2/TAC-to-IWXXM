"""Delete a signed-in account: work sessions plus the Auth user (TR-18 / FR-098).

Order: one DB transaction deletes the rows, then calls the Auth Admin API
inside that transaction. When the Admin API fails the transaction rolls
back, so nothing is deleted and the caller can retry. When the Admin API
succeeds but the commit then fails, the Auth user is gone and the rows are
left; that case is logged (user id only) for an operator to clean up.
"""

from __future__ import annotations

import logging
from collections.abc import Callable
from uuid import UUID

import httpx
from sqlalchemy import delete

from . import privacy_store

logger = logging.getLogger(__name__)

WORK_SESSIONS_TABLE = "tac_work_sessions"
ADMIN_TIMEOUT_SECONDS = 10.0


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


def delete_account(
    user_id: UUID,
    *,
    client_id: UUID | None,
    delete_auth_user: Callable[[], None],
) -> int:
    """
    Delete the user's work sessions (and optional browser data), then the Auth user.

    Parameters
    ----------
    user_id : UUID
        Auth user id (JWT ``sub``).
    client_id : UUID or None
        Browser id whose privacy data is also deleted.
    delete_auth_user : callable
        Deletes the Auth user; raising rolls back the row deletes.

    Returns
    -------
    int
        Work sessions deleted.
    """
    engine = privacy_store.get_engine()
    sessions = privacy_store.table(WORK_SESSIONS_TABLE)
    auth_deleted = False
    try:
        with engine.begin() as conn:
            result = conn.execute(delete(sessions).where(sessions.c.user_id == user_id))
            if client_id is not None:
                privacy_store.delete_client_rows(conn, client_id)
            delete_auth_user()
            auth_deleted = True
    except Exception:
        if auth_deleted:
            logger.exception("Auth user %s deleted but row delete did not commit", user_id)
        raise
    return int(result.rowcount)
