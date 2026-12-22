"""Station incident log routes (FR-095).

Public reads; signed-in writes. Only the opener may change, close or reopen
an incident; other users get 404 so ids do not leak. No delete.
[Corpus: api] [Corpus: fr FR-095]
"""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query

from src.routers.station_health_route_utils import body_limit, iso, normalize_icao, require_user_id, user_id
from src.schemas.station_health_incidents import (
    IncidentCreateRequest,
    IncidentListResponse,
    IncidentModel,
    IncidentUpdateRequest,
)
from src.services.station_incident_store import (
    IncidentLimitError,
    IncidentRecord,
    create_incident,
    list_incidents,
    update_incident,
)
from src.utilities.security import verify_optional_supabase_token, verify_supabase_token

router = APIRouter(prefix="/api/v1", tags=["Station health"])

MAX_BODY_BYTES = 16 * 1024


def _model(record: IncidentRecord, caller: str | None) -> IncidentModel:
    """
    Map a stored incident to the response model.

    Parameters
    ----------
    record : IncidentRecord
        Stored incident.
    caller : str | None
        Caller user id, or ``None`` for guests.

    Returns
    -------
    IncidentModel
        Response item.
    """
    return IncidentModel(
        id=str(record.id),
        icao=record.icao,
        metric_id=record.metric_id,
        title=record.title,
        detail=record.detail,
        corrective_action=record.corrective_action,
        status=record.status,
        opened_at=iso(record.opened_at) or "",
        opened_by_me=caller is not None and caller == record.opened_by,
        closed_at=iso(record.closed_at),
    )


@router.get("/station-health/incidents", response_model=IncidentListResponse, summary="List station incidents")
def get_incidents(
    status: str = Query(default="all", pattern=r"^(open|closed|all)$"),
    icao: str | None = Query(default=None, max_length=8),
    claims: dict[str, Any] | None = Depends(verify_optional_supabase_token),
) -> IncidentListResponse:
    """
    List incidents, open ones first, then newest first (at most 500).

    Parameters
    ----------
    status : str
        ``open``, ``closed`` or ``all``.
    icao : str | None
        Optional station filter.
    claims : dict[str, Any] | None
        Optional token claims.

    Returns
    -------
    IncidentListResponse
        Incidents.
    """
    code = normalize_icao(icao) if icao else None
    caller = user_id(claims)
    return IncidentListResponse(incidents=[_model(item, caller) for item in list_incidents(status=status, icao=code)])


@router.post(
    "/station-health/incidents",
    response_model=IncidentModel,
    status_code=201,
    summary="Open an incident",
    dependencies=[Depends(body_limit(MAX_BODY_BYTES))],
    responses={
        401: {"description": "Sign in"},
        409: {"description": "Incident limit reached"},
        413: {"description": "Body too large"},
    },
)
def post_incident(
    body: IncidentCreateRequest, claims: dict[str, Any] = Depends(verify_supabase_token)
) -> IncidentModel:
    """
    Open an incident for a station metric.

    Parameters
    ----------
    body : IncidentCreateRequest
        Incident fields.
    claims : dict[str, Any]
        Verified token claims.

    Returns
    -------
    IncidentModel
        Stored incident.

    Raises
    ------
    HTTPException
        409 when the caller reached the open or the daily incident limit.
    """
    caller = require_user_id(claims)
    try:
        record = create_incident(
            icao=normalize_icao(body.icao),
            metric_id=body.metric_id,
            title=body.title,
            detail=body.detail,
            corrective_action=body.corrective_action,
            user_id=caller,
        )
    except IncidentLimitError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return _model(record, caller)


@router.patch(
    "/station-health/incidents/{incident_id}",
    response_model=IncidentModel,
    summary="Change, close or reopen an incident you opened",
    dependencies=[Depends(body_limit(MAX_BODY_BYTES))],
    responses={401: {"description": "Sign in"}, 404: {"description": "No incident you opened"}},
)
def patch_incident(
    incident_id: uuid.UUID,
    body: IncidentUpdateRequest,
    claims: dict[str, Any] = Depends(verify_supabase_token),
) -> IncidentModel:
    """
    Change an incident the caller opened.

    Parameters
    ----------
    incident_id : uuid.UUID
        Incident id (422 when not a UUID).
    body : IncidentUpdateRequest
        Changes.
    claims : dict[str, Any]
        Verified token claims.

    Returns
    -------
    IncidentModel
        Updated incident.

    Raises
    ------
    HTTPException
        404 when the incident does not exist or another user opened it; 409
        when a reopen would pass the open incident limit.
    """
    caller = require_user_id(claims)
    changes = body.model_dump(exclude_none=True)
    try:
        record = update_incident(incident_id, user_id=caller, changes=changes)
    except IncidentLimitError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    if record is None:
        raise HTTPException(status_code=404, detail="No incident you opened with this id")
    return _model(record, caller)
