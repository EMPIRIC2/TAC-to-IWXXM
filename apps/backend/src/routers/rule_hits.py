"""GET /api/v1/rule-hits: per-user rule hit counts for the Rule catalogs page.

[Corpus: product §F7] [Corpus: product §F31] [Corpus: api]
"""

from __future__ import annotations

from collections import Counter
from collections.abc import Iterable
from typing import Any, cast
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError

from ..services import work_session_service
from ..utilities.security import verify_supabase_token

router = APIRouter(prefix="/api/v1", tags=["Catalogs"])

_INVALID_SUBJECT = {"code": "invalid_subject"}
_UNAVAILABLE = {
    "code": "rule_hits_unavailable",
    "message": "Rule hit counts are unavailable because the work session database cannot be reached.",
}


class RuleHitsResponse(BaseModel):
    """
    Response for GET /api/v1/rule-hits.

    Attributes
    ----------
    hits : dict[str, int]
        Issue code to the number of the caller's sessions that hit it.
    sessions_scanned : int
        Number of non-deleted work sessions read.
    """

    hits: dict[str, int] = Field(
        default_factory=dict,
        description="Issue code -> number of the caller's sessions with at least one issue of that code",
    )
    sessions_scanned: int = Field(default=0, description="Non-deleted work sessions read")


def session_codes(issues: object) -> set[str]:
    """
    Return the distinct issue codes in one session ``issues`` value.

    Parameters
    ----------
    issues : object
        The ``issues`` JSON column: a list of issue objects. Items that are not
        objects, or have no non-empty string ``code``, are ignored.

    Returns
    -------
    set[str]
        Distinct, stripped issue codes.
    """
    if not isinstance(issues, list):
        return set()
    codes: set[str] = set()
    for item in cast(list[object], issues):
        if not isinstance(item, dict):
            continue
        code = cast(dict[str, Any], item).get("code")
        if isinstance(code, str) and code.strip():
            codes.add(code.strip())
    return codes


def count_rule_hits(issue_columns: Iterable[object]) -> RuleHitsResponse:
    """
    Count each issue code once per session.

    Parameters
    ----------
    issue_columns : Iterable[object]
        One ``issues`` column value per session.

    Returns
    -------
    RuleHitsResponse
        Hit counts and the number of sessions read.
    """
    hits: Counter[str] = Counter()
    scanned = 0
    for issues in issue_columns:
        scanned += 1
        hits.update(session_codes(issues))
    return RuleHitsResponse(hits=dict(sorted(hits.items())), sessions_scanned=scanned)


def _load_issue_columns(user_id: UUID) -> list[object]:
    """
    Read the ``issues`` column of the user's non-deleted work sessions.

    Parameters
    ----------
    user_id : UUID
        Session owner.

    Returns
    -------
    list[object]
        One ``issues`` value per session.
    """
    table = work_session_service._table()
    stmt = select(table.c.issues).where(table.c.user_id == user_id, table.c.deleted_at.is_(None))
    with work_session_service._get_engine().connect() as conn:
        return [row[0] for row in conn.execute(stmt)]


@router.get(
    "/rule-hits",
    response_model=RuleHitsResponse,
    summary="Per-user rule hit counts",
    responses={
        401: {
            "description": "Missing or invalid Bearer token, or a token subject that is not a UUID (code invalid_subject)"
        },
        503: {"description": "Work session database unavailable (code rule_hits_unavailable)"},
    },
)
def rule_hits(user: dict[str, Any] = Depends(verify_supabase_token)) -> RuleHitsResponse:
    """
    Count how many of the caller's work sessions hit each rule.

    Reads ``tac_work_sessions.issues`` for the caller's non-deleted sessions.
    Each ``issues`` value is the conversion log list the frontend saves
    (``conversionLog.issues``): objects shaped like ``ConversionIssue`` with
    ``source`` and ``message`` and optional ``code``, ``severity``, ``level``,
    ``hint``, ``layer``, ``location``, ``start``, ``end``. A session counts
    once for each distinct non-empty ``code`` it holds, so a code that appears
    twice in one session adds 1.

    Parameters
    ----------
    user : dict[str, Any]
        Verified JWT claims (``sub`` is the user id).

    Returns
    -------
    RuleHitsResponse
        ``hits`` (code -> session count) and ``sessions_scanned``.

    Raises
    ------
    HTTPException
        401 without a valid token or when ``sub`` is not a UUID
        (``invalid_subject``); 503 ``rule_hits_unavailable`` when the database
        cannot be read.
    """
    try:
        user_id = UUID(str(user.get("sub") or user.get("user_id")))
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=_INVALID_SUBJECT) from exc
    try:
        columns = _load_issue_columns(user_id)
    except (HTTPException, SQLAlchemyError) as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=_UNAVAILABLE) from exc
    return count_rule_hits(columns)
