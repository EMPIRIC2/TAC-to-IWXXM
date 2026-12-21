"""Station report schedule routes (FR-094).

Public reads; signed-in writes. A schedule is a shared station setting: any
signed-in user may set one, and only the user who set it last may delete it
(others get 404). Every write keeps ``updated_by`` and ``updated_at``.
[Corpus: api] [Corpus: fr FR-094]
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Response

from src.routers.station_health_route_utils import body_limit, iso, normalize_icao, require_user_id, user_id
from src.schemas.station_health_schedules import ScheduleListResponse, ScheduleModel, ScheduleWriteRequest
from src.services.station_health_schedule import StationSchedule, load_schedule_registry
from src.services.station_schedule_store import (
    ScheduleRecord,
    delete_schedule,
    get_schedule,
    list_schedules,
    upsert_schedule,
)
from src.utilities.security import verify_optional_supabase_token, verify_supabase_token

router = APIRouter(prefix="/api/v1", tags=["Station health"])

MAX_BODY_BYTES = 4 * 1024


def _operator_model(record: ScheduleRecord, caller: str | None) -> ScheduleModel:
    """
    Map a stored schedule to the response model.

    Parameters
    ----------
    record : ScheduleRecord
        Stored schedule.
    caller : str | None
        Caller user id, or ``None`` for guests.

    Returns
    -------
    ScheduleModel
        Response item.
    """
    return ScheduleModel(
        icao=record.icao,
        metar_interval_minutes=record.metar_interval_minutes,
        operating=record.operating,
        operating_hours_utc=record.operating_hours_utc,
        taf_type_hours=record.taf_type_hours,
        source="operator",
        updated_at=iso(record.updated_at),
        set_by_me=caller is not None and caller == record.updated_by,
    )


def _registry_model(schedule: StationSchedule) -> ScheduleModel:
    """
    Map a file-registry schedule to the response model.

    Parameters
    ----------
    schedule : StationSchedule
        Registry schedule.

    Returns
    -------
    ScheduleModel
        Response item.
    """
    hours = [list(pair) for pair in schedule.operating_hours_utc] if schedule.operating_hours_utc else None
    return ScheduleModel(
        icao=schedule.icao,
        metar_interval_minutes=schedule.interval_minutes,
        operating=schedule.operating,
        operating_hours_utc=hours,
        taf_type_hours=schedule.taf_type_hours,
        source="registry",
        updated_at=None,
        set_by_me=False,
    )


@router.get("/station-health/schedules", response_model=ScheduleListResponse, summary="List station schedules")
def get_schedules(
    claims: dict[str, Any] | None = Depends(verify_optional_supabase_token),
) -> ScheduleListResponse:
    """
    List operator schedules, then file-registry schedules they do not replace.

    Parameters
    ----------
    claims : dict[str, Any] | None
        Optional token claims.

    Returns
    -------
    ScheduleListResponse
        Schedules ordered by ICAO.
    """
    caller = user_id(claims)
    items = {record.icao: _operator_model(record, caller) for record in list_schedules()}
    for icao, schedule in load_schedule_registry().items():
        items.setdefault(icao, _registry_model(schedule))
    return ScheduleListResponse(schedules=[items[key] for key in sorted(items)])


@router.get(
    "/station-health/schedules/{icao}",
    response_model=ScheduleModel,
    summary="Station schedule",
    responses={404: {"description": "No schedule for this station"}},
)
def get_one_schedule(
    icao: str,
    claims: dict[str, Any] | None = Depends(verify_optional_supabase_token),
) -> ScheduleModel:
    """
    Return the schedule for one station (operator first, then file registry).

    Parameters
    ----------
    icao : str
        Station ICAO.
    claims : dict[str, Any] | None
        Optional token claims.

    Returns
    -------
    ScheduleModel
        Schedule.

    Raises
    ------
    HTTPException
        404 when no schedule exists.
    """
    code = normalize_icao(icao)
    record = get_schedule(code)
    if record is not None:
        return _operator_model(record, user_id(claims))
    registry = load_schedule_registry().get(code)
    if registry is None:
        raise HTTPException(status_code=404, detail="No schedule for this station")
    return _registry_model(registry)


@router.patch(
    "/station-health/schedules/{icao}",
    response_model=ScheduleModel,
    summary="Set a station schedule",
    dependencies=[Depends(body_limit(MAX_BODY_BYTES))],
    responses={401: {"description": "Sign in"}, 413: {"description": "Body too large"}},
)
def patch_schedule(
    icao: str,
    body: ScheduleWriteRequest,
    claims: dict[str, Any] = Depends(verify_supabase_token),
) -> ScheduleModel:
    """
    Create or replace the schedule for one station.

    Parameters
    ----------
    icao : str
        Station ICAO.
    body : ScheduleWriteRequest
        Schedule fields.
    claims : dict[str, Any]
        Verified token claims.

    Returns
    -------
    ScheduleModel
        Stored schedule.
    """
    caller = require_user_id(claims)
    hours = [list(pair) for pair in body.operating_hours_utc] if body.operating_hours_utc else None
    record = upsert_schedule(
        icao=normalize_icao(icao),
        metar_interval_minutes=body.metar_interval_minutes,
        operating=body.operating,
        operating_hours_utc=hours,
        taf_type_hours=body.taf_type_hours,
        user_id=caller,
    )
    return _operator_model(record, caller)


@router.delete(
    "/station-health/schedules/{icao}",
    status_code=204,
    summary="Delete a station schedule you set",
    responses={401: {"description": "Sign in"}, 404: {"description": "No schedule you set"}},
)
def remove_schedule(icao: str, claims: dict[str, Any] = Depends(verify_supabase_token)) -> Response:
    """
    Delete the schedule when the caller set it last.

    Parameters
    ----------
    icao : str
        Station ICAO.
    claims : dict[str, Any]
        Verified token claims.

    Returns
    -------
    Response
        Empty 204 response.

    Raises
    ------
    HTTPException
        404 when there is no schedule the caller set.
    """
    if not delete_schedule(normalize_icao(icao), require_user_id(claims)):
        raise HTTPException(status_code=404, detail="No schedule you set for this station")
    return Response(status_code=204)
