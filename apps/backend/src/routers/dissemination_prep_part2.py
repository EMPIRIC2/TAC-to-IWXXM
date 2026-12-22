"""Draft bulletin routes (FR-096) [Corpus: api] [Corpus: dissemination-posture §1, §3].

Save, list, read, change and delete draft bulletins. A draft is never sent:
there is no send route. EDIS with IWXXM is refused (EDIS takes TAC only;
IWXXM goes over AMHS). ``contact_id`` must be one of the caller's contacts.
"""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import Engine

from ..schemas.dissemination_prep_part2 import DraftIn, DraftPatch
from ..services import dissemination_prep_drafts as drafts
from ..services.dissemination_prep_store import LimitReachedError, get_contact
from .dissemination_prep import DRAFT_BODY, Claims, Db, body_limit, limit_conflict, recheck, user_id

router = APIRouter(prefix="/api/v1/dissemination", tags=["Dissemination"])
_NOT_FOUND = "Not found."


def _rules(engine: Engine, uid: str, payload: dict[str, object]) -> None:
    """Apply the rules a single field cannot check.

    Parameters
    ----------
    engine : Engine
        Database.
    uid : str
        Caller.
    payload : dict[str, object]
        Checked JSON-safe draft.

    Raises
    ------
    HTTPException
        422 for EDIS with IWXXM, or a contact the caller does not own.
    """
    problem = drafts.edis_format_error(payload)
    if problem is not None:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=problem)
    contact = payload.get("contact_id")
    if contact is not None and get_contact(engine, uid, UUID(str(contact))) is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Choose a contact from your address book.",
        )


@router.get("/drafts")
def list_drafts(claims: Claims, engine: Db) -> dict[str, object]:
    """List the caller's drafts, newest first.

    Parameters
    ----------
    claims : dict[str, Any]
        Verified claims.
    engine : Engine
        Database.

    Returns
    -------
    dict[str, object]
        ``drafts`` and ``count``.
    """
    rows = drafts.list_drafts(engine, user_id(claims))
    return {"drafts": rows, "count": len(rows)}


@router.post(
    "/drafts",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(body_limit(DRAFT_BODY))],
)
def create_draft(body: DraftIn, claims: Claims, engine: Db) -> dict[str, object]:
    """Save a new draft.

    Parameters
    ----------
    body : DraftIn
        Draft.
    claims : dict[str, Any]
        Verified claims.
    engine : Engine
        Database.

    Returns
    -------
    dict[str, object]
        Stored draft.

    Raises
    ------
    HTTPException
        409 when the draft limit is reached.
    """
    uid = user_id(claims)
    payload = body.model_dump(mode="json")
    _rules(engine, uid, payload)
    try:
        return drafts.create_draft(engine, uid, payload)
    except LimitReachedError as exc:
        raise limit_conflict("drafts", drafts.MAX_DRAFTS) from exc


@router.get("/drafts/{draft_id}")
def get_draft(draft_id: UUID, claims: Claims, engine: Db) -> dict[str, object]:
    """Read one draft.

    Parameters
    ----------
    draft_id : UUID
        Draft id.
    claims : dict[str, Any]
        Verified claims.
    engine : Engine
        Database.

    Returns
    -------
    dict[str, object]
        Full draft.

    Raises
    ------
    HTTPException
        404 when the caller does not own the draft.
    """
    row = drafts.get_draft(engine, user_id(claims), draft_id)
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND)
    return row


@router.patch("/drafts/{draft_id}", dependencies=[Depends(body_limit(DRAFT_BODY))])
def patch_draft(draft_id: UUID, body: DraftPatch, claims: Claims, engine: Db) -> dict[str, object]:
    """Change a draft; the merged draft is checked again.

    Parameters
    ----------
    draft_id : UUID
        Draft id.
    body : DraftPatch
        Fields to change.
    claims : dict[str, Any]
        Verified claims.
    engine : Engine
        Database.

    Returns
    -------
    dict[str, object]
        Stored draft.

    Raises
    ------
    HTTPException
        404 when the caller does not own the draft.
    """
    uid = user_id(claims)
    current = drafts.get_draft(engine, uid, draft_id)
    if current is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND)
    fields = {key: current[key] for key in DraftIn.model_fields}
    merged = {**fields, **body.model_dump(mode="json", include=body.model_fields_set)}
    payload = recheck(DraftIn, merged)
    _rules(engine, uid, payload)
    stored = drafts.update_draft(engine, uid, draft_id, payload)
    if stored is None:  # deleted between read and write
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND)
    return stored


@router.delete("/drafts/{draft_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_draft(draft_id: UUID, claims: Claims, engine: Db) -> Response:
    """Delete a draft.

    Parameters
    ----------
    draft_id : UUID
        Draft id.
    claims : dict[str, Any]
        Verified claims.
    engine : Engine
        Database.

    Returns
    -------
    Response
        Empty 204.

    Raises
    ------
    HTTPException
        404 when the caller does not own the draft.
    """
    if not drafts.delete_draft(engine, user_id(claims), draft_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


__all__ = ["router"]
