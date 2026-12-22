"""Signed-in account deletion (TR-18 / FR-098)."""

from __future__ import annotations

import logging
from collections.abc import Callable
from typing import Any, cast
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel
from sqlalchemy.exc import SQLAlchemyError

from metar_shared.supabase_env import get_supabase_secret_key, get_supabase_url

try:
    from ..services import account_deletion, privacy_store
    from ..utilities.abuse_controls import get_limiter
    from ..utilities.security import verify_supabase_token
except ImportError:  # pragma: no cover - script load
    from services import account_deletion, privacy_store  # type: ignore[no-redef]
    from utilities.abuse_controls import get_limiter  # type: ignore[no-redef]
    from utilities.security import verify_supabase_token  # type: ignore[no-redef]

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1", tags=["Account"])
_limiter = get_limiter()
_limit = cast(Callable[..., Any], cast(Any, _limiter).limit("10/minute"))


class AccountDeleteResponse(BaseModel):
    """
    Result of deleting the signed-in account.

    Attributes
    ----------
    deleted : bool
        Always true on success.
    deleted_work_sessions : int
        Saved work sessions deleted.
    """

    deleted: bool
    deleted_work_sessions: int


def _error(status_code: int, code: str) -> HTTPException:
    """
    HTTP error with a machine-readable code.

    Parameters
    ----------
    status_code : int
        HTTP status.
    code : str
        Error code.

    Returns
    -------
    HTTPException
        Exception with ``detail={"code": code}``.
    """
    return HTTPException(status_code=status_code, detail={"code": code})


def _user_id(claims: dict[str, Any]) -> UUID:
    """
    Auth user id from verified claims.

    Parameters
    ----------
    claims : dict
        Verified JWT claims.

    Returns
    -------
    UUID
        ``sub`` as UUID.

    Raises
    ------
    HTTPException
        401 when ``sub`` is not a UUID.
    """
    try:
        return UUID(str(claims["sub"]))
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token subject") from exc


def _admin_config() -> tuple[str, str]:
    """
    Supabase URL and server secret key, or 503 when either is missing.

    Returns
    -------
    tuple of str
        ``(supabase_url, secret_key)``.

    Raises
    ------
    HTTPException
        503 ``account_deletion_unavailable``.
    """
    url = get_supabase_url().strip()
    secret = get_supabase_secret_key().strip()
    if not url or not secret:
        raise _error(status.HTTP_503_SERVICE_UNAVAILABLE, "account_deletion_unavailable")
    return url, secret


@router.delete(
    "/account",
    response_model=AccountDeleteResponse,
    responses={503: {"description": "Account deletion is not configured on this server."}},
)
@_limit
def delete_account(
    request: Request,
    claims: dict[str, Any] = Depends(verify_supabase_token),
    client_id: UUID | None = Query(default=None, description="Browser id whose usage data is also deleted."),
) -> dict[str, Any]:
    """
    Delete the signed-in account, its saved work sessions, and optional browser data.

    Parameters
    ----------
    request : Request
        Incoming request (rate limit).
    claims : dict
        Verified token claims.
    client_id : UUID or None
        Browser id whose usage events and error reports are also deleted.

    Returns
    -------
    dict
        ``{"deleted": true, "deleted_work_sessions": n}``.

    Raises
    ------
    HTTPException
        503 when deletion is not configured or the database fails; 502 when
        the sign-in service refuses the delete (nothing is deleted then).
    """
    user_id = _user_id(claims)
    url, secret = _admin_config()
    try:
        deleted = account_deletion.delete_account(
            user_id,
            client_id=client_id,
            delete_auth_user=lambda: account_deletion.admin_delete_auth_user(
                user_id, supabase_url=url, secret_key=secret
            ),
        )
    except account_deletion.AuthDeleteFailedError as exc:
        logger.warning("Account delete refused by Auth Admin API for user %s: %s", user_id, exc)
        raise _error(status.HTTP_502_BAD_GATEWAY, "auth_delete_failed") from exc
    except (privacy_store.PrivacyStoreUnavailableError, SQLAlchemyError) as exc:
        raise _error(status.HTTP_503_SERVICE_UNAVAILABLE, "account_deletion_unavailable") from exc
    return {"deleted": True, "deleted_work_sessions": deleted}


# Tests may rebind the process limiter.
limiter = _limiter
