"""Dissemination preparation routes (FR-096) [Corpus: api] [Corpus: fr FR-090..FR-097].

Station defaults, address book, heading builder, heading check and status.
Every route needs sign-in and is scoped to the caller (``sub``); other users'
ids return 404. There is no send route: sending is not connected, and no
WIS2, EDIS or AMHS transport exists [Corpus: dissemination-posture].
"""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from dataclasses import asdict
from typing import Annotated, Any, Final
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Path, Request, Response, status
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel, ValidationError
from sqlalchemy import Engine

from ..schemas.dissemination_prep import (
    ContactIn,
    ContactPatch,
    HeadingCheckRequest,
    HeadingRequest,
    StationDefaultPatch,
    normalize_icao,
)
from ..services import dissemination_prep_store as store
from ..services.dissemination_prep_db import prep_engine
from ..services.dissemination_prep_heading import build_heading, check_heading, report_problem, report_station
from ..utilities.security import verify_supabase_token
from ..utilities.token_subject import SIGN_IN_AGAIN, token_subject

SMALL_BODY: Final[int] = 16 * 1024
DRAFT_BODY: Final[int] = 64 * 1024

router = APIRouter(prefix="/api/v1/dissemination", tags=["Dissemination"])

Claims = Annotated[dict[str, Any], Depends(verify_supabase_token)]
Db = Annotated[Engine, Depends(prep_engine)]


def body_limit(max_bytes: int) -> Callable[[Request], Awaitable[None]]:
    """Return a dependency that rejects bodies over ``max_bytes`` with 413.

    Parameters
    ----------
    max_bytes : int
        Largest accepted body in bytes.

    Returns
    -------
    Callable[[Request], Awaitable[None]]
        FastAPI dependency.
    """

    async def _check(request: Request) -> None:
        """Reject an oversized body by ``Content-Length`` or by its real size.

        Parameters
        ----------
        request : Request
            Incoming request.

        Raises
        ------
        HTTPException
            413 when the body is too large.
        """
        declared = request.headers.get("content-length", "")
        too_big = declared.isdigit() and int(declared) > max_bytes
        if too_big or len(await request.body()) > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail=f"The request is larger than {max_bytes // 1024} KB.",
            )

    return _check


def user_id(claims: dict[str, Any]) -> str:
    """Return the caller's user id from verified claims.

    Parameters
    ----------
    claims : dict[str, Any]
        Verified JWT claims.

    Returns
    -------
    str
        ``sub`` claim.

    Raises
    ------
    HTTPException
        401 when ``sub`` is missing, too long or holds control characters.
    """
    sub = token_subject(claims)
    if sub is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=SIGN_IN_AGAIN)
    return sub


def recheck(model: type[BaseModel], data: dict[str, object]) -> dict[str, object]:
    """Check a merged body as a full model; errors become a normal 422.

    Parameters
    ----------
    model : type[BaseModel]
        Full model class.
    data : dict[str, object]
        Merged fields.

    Returns
    -------
    dict[str, object]
        JSON-safe checked fields.

    Raises
    ------
    RequestValidationError
        When the merged fields are not valid.
    """
    try:
        return model.model_validate(data).model_dump(mode="json")
    except ValidationError as exc:
        raise RequestValidationError(exc.errors(include_url=False, include_context=False)) from exc


def limit_conflict(what: str, limit: int) -> HTTPException:
    """Return the 409 for a reached per-user limit.

    Parameters
    ----------
    what : str
        Plural noun, such as ``contacts``.
    limit : int
        The limit.

    Returns
    -------
    HTTPException
        409 error.
    """
    return HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail=f"You can keep up to {limit} {what}. Delete one to add another.",
    )


def _icao(icao: str) -> str:
    """Normalise a path ICAO or raise 422.

    Parameters
    ----------
    icao : str
        Path value.

    Returns
    -------
    str
        Upper-case ICAO.

    Raises
    ------
    HTTPException
        422 when it is not an ICAO location indicator.
    """
    try:
        return normalize_icao(icao)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)) from exc


IcaoPath = Annotated[str, Path(max_length=8)]
_NOT_FOUND = "Not found."


@router.get("/station-defaults")
def list_station_defaults(claims: Claims, engine: Db) -> dict[str, object]:
    """List the caller's station defaults.

    Parameters
    ----------
    claims : dict[str, Any]
        Verified claims.
    engine : Engine
        Database.

    Returns
    -------
    dict[str, object]
        ``stations`` and ``count``.
    """
    rows = store.list_defaults(engine, user_id(claims))
    return {"stations": [asdict(row) for row in rows], "count": len(rows)}


@router.patch("/station-defaults/{icao}", dependencies=[Depends(body_limit(SMALL_BODY))])
def patch_station_default(icao: IcaoPath, body: StationDefaultPatch, claims: Claims, engine: Db) -> dict[str, object]:
    """Create or change one station's defaults.

    Parameters
    ----------
    icao : str
        Station.
    body : StationDefaultPatch
        Fields to set.
    claims : dict[str, Any]
        Verified claims.
    engine : Engine
        Database.

    Returns
    -------
    dict[str, object]
        Stored station default.

    Raises
    ------
    HTTPException
        409 when the station limit is reached.
    """
    changes = body.model_dump(include=body.model_fields_set)
    try:
        row = store.upsert_default(engine, user_id(claims), _icao(icao), changes)
    except store.LimitReachedError as exc:
        raise limit_conflict("stations", store.MAX_STATIONS) from exc
    return asdict(row)


@router.delete("/station-defaults/{icao}", status_code=status.HTTP_204_NO_CONTENT)
def delete_station_default(icao: IcaoPath, claims: Claims, engine: Db) -> Response:
    """Delete one station's defaults.

    Parameters
    ----------
    icao : str
        Station.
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
        404 when the caller has no default for the station.
    """
    if not store.delete_default(engine, user_id(claims), _icao(icao)):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/contacts")
def list_contacts(claims: Claims, engine: Db) -> dict[str, object]:
    """List the caller's address book.

    Parameters
    ----------
    claims : dict[str, Any]
        Verified claims.
    engine : Engine
        Database.

    Returns
    -------
    dict[str, object]
        ``contacts`` and ``count``.
    """
    rows = store.list_contacts(engine, user_id(claims))
    return {"contacts": rows, "count": len(rows)}


@router.post(
    "/contacts",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(body_limit(SMALL_BODY))],
)
def create_contact(body: ContactIn, claims: Claims, engine: Db) -> dict[str, object]:
    """Add a contact.

    Parameters
    ----------
    body : ContactIn
        Contact.
    claims : dict[str, Any]
        Verified claims.
    engine : Engine
        Database.

    Returns
    -------
    dict[str, object]
        Stored contact.

    Raises
    ------
    HTTPException
        409 when the contact limit is reached.
    """
    try:
        return store.create_contact(engine, user_id(claims), body.model_dump(mode="json"))
    except store.LimitReachedError as exc:
        raise limit_conflict("contacts", store.MAX_CONTACTS) from exc


@router.patch("/contacts/{contact_id}", dependencies=[Depends(body_limit(SMALL_BODY))])
def patch_contact(contact_id: UUID, body: ContactPatch, claims: Claims, engine: Db) -> dict[str, object]:
    """Change a contact; the merged contact is checked again.

    Parameters
    ----------
    contact_id : UUID
        Contact id.
    body : ContactPatch
        Fields to change.
    claims : dict[str, Any]
        Verified claims.
    engine : Engine
        Database.

    Returns
    -------
    dict[str, object]
        Stored contact.

    Raises
    ------
    HTTPException
        404 when the caller does not own the contact.
    """
    uid = user_id(claims)
    current = store.get_contact(engine, uid, contact_id)
    if current is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND)
    fields = {key: current[key] for key in ("name", "channel", "address", "products")}
    merged = {**fields, **body.model_dump(include=body.model_fields_set)}
    stored = store.update_contact(engine, uid, contact_id, recheck(ContactIn, merged))
    if stored is None:  # deleted between read and write
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND)
    return stored


@router.delete("/contacts/{contact_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_contact(contact_id: UUID, claims: Claims, engine: Db) -> Response:
    """Delete a contact.

    Parameters
    ----------
    contact_id : UUID
        Contact id.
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
        404 when the caller does not own the contact.
    """
    if not store.delete_contact(engine, user_id(claims), contact_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/heading", dependencies=[Depends(body_limit(DRAFT_BODY))])
def heading(body: HeadingRequest, claims: Claims, engine: Db) -> dict[str, object]:
    """Build the bulletin heading for the reports (WMO-386, posture Key Findings 8).

    Parameters
    ----------
    body : HeadingRequest
        Reports and an optional station override.
    claims : dict[str, Any]
        Verified claims.
    engine : Engine
        Database.

    Returns
    -------
    dict[str, object]
        Heading parts, ``auto``, ``missing`` and both heading lines.

    Raises
    ------
    HTTPException
        422 when a report's text names another product or its TAF validity is not valid.
    """
    for report in body.reports:
        problem = report_problem(report.product, report.tac)
        if problem is not None:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=problem)
    station = body.station_override or report_station(body.reports[0].tac)
    defaults = None if station is None else store.get_default(engine, user_id(claims), station)
    return build_heading(body.reports, station=station, defaults=defaults)


@router.post("/heading/check", dependencies=[Depends(body_limit(SMALL_BODY))])
def heading_check(body: HeadingCheckRequest, claims: Claims) -> dict[str, object]:
    """Check heading parts and return per-field errors.

    Parameters
    ----------
    body : HeadingCheckRequest
        Heading parts.
    claims : dict[str, Any]
        Verified claims.

    Returns
    -------
    dict[str, object]
        ``valid``, ``errors``, ``fields`` and the heading lines.
    """
    user_id(claims)
    return check_heading(body.model_dump())


@router.get("/status")
def dissemination_status(claims: Claims) -> dict[str, object]:
    """Report that sending is not connected (no channel is live).

    Parameters
    ----------
    claims : dict[str, Any]
        Verified claims.

    Returns
    -------
    dict[str, object]
        Channel states, an empty sent log and the official-route note.
    """
    user_id(claims)
    return {
        "sending_connected": False,
        "channels": [
            {
                "id": "wis2",
                "state": "not_connected",
                "note": "Connection to the CMO central WIS2 node is being set up.",
            },
            {
                "id": "edis",
                "state": "pending_registration",
                "note": "Registration with RTH Washington is pending.",
            },
        ],
        "sent_log": [],
        "official_route_note": "AMHS is the official route for IWXXM. WIS2 is a supplementary channel.",
    }


__all__ = ["DRAFT_BODY", "SMALL_BODY", "body_limit", "limit_conflict", "recheck", "router", "user_id"]
