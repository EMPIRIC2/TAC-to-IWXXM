"""Store for operator-set station report schedules (FR-094).

Schedules are shared station settings: any signed-in user may set one. Every
write keeps ``updated_by`` (the user id) and ``updated_at``. Only the user who
last set a schedule may delete it. Availability uses these schedules first,
then the file registry (``station_health_schedule``).
[Corpus: fr FR-094] [Corpus: api]
"""

from __future__ import annotations

import logging
import time
from dataclasses import dataclass
from datetime import datetime
from threading import Lock
from typing import Final, cast

from sqlalchemy import delete, select
from sqlalchemy.engine import RowMapping

from src.services.dissemination_prep_db import upsert
from src.services.station_health_db import as_utc, get_engine, station_report_schedules, utc_now
from src.services.station_health_schedule import StationSchedule

logger = logging.getLogger(__name__)

SNAPSHOT_TTL_SECONDS: Final[float] = 15.0

_snapshot_lock = Lock()
_snapshot: tuple[float, dict[str, StationSchedule]] | None = None


@dataclass(frozen=True, slots=True)
class ScheduleRecord:
    """
    One stored schedule row.

    Attributes
    ----------
    icao : str
        Station ICAO.
    metar_interval_minutes : int
        30 or 60.
    operating : str
        ``F`` (24 hours) or ``P`` (part of the day).
    operating_hours_utc : list[list[int]] | None
        Inclusive UTC hour ranges when ``P``.
    taf_type_hours : int | None
        Routine TAF validity (9, 24 or 30), or ``None`` when no TAF is issued.
    updated_by : str
        User id of the last writer.
    updated_at : datetime | None
        Last write time (UTC).
    """

    icao: str
    metar_interval_minutes: int
    operating: str
    operating_hours_utc: list[list[int]] | None
    taf_type_hours: int | None
    updated_by: str
    updated_at: datetime | None


def _hours(raw: object) -> list[list[int]] | None:
    """
    Coerce stored JSON hour ranges.

    Parameters
    ----------
    raw : object
        JSON value from the row.

    Returns
    -------
    list[list[int]] | None
        Hour ranges, or ``None``.
    """
    if not isinstance(raw, list):
        return None
    return [[int(pair[0]), int(pair[1])] for pair in cast(list[list[int]], raw)] or None


def _record(row: RowMapping) -> ScheduleRecord:
    """
    Map a database row to a ``ScheduleRecord``.

    Parameters
    ----------
    row : RowMapping
        Selected row.

    Returns
    -------
    ScheduleRecord
        Typed record.
    """
    taf = row["taf_type_hours"]
    return ScheduleRecord(
        icao=str(row["icao"]),
        metar_interval_minutes=int(row["metar_interval_minutes"]),
        operating=str(row["operating"]),
        operating_hours_utc=_hours(row["operating_hours_utc"]),
        taf_type_hours=None if taf is None else int(taf),
        updated_by=str(row["updated_by"]),
        updated_at=as_utc(row["updated_at"]),
    )


def to_station_schedule(record: ScheduleRecord) -> StationSchedule:
    """
    Convert a stored schedule to the Tier 1 ``StationSchedule``.

    Parameters
    ----------
    record : ScheduleRecord
        Stored schedule.

    Returns
    -------
    StationSchedule
        Schedule for availability counts.
    """
    hours = tuple((pair[0], pair[1]) for pair in record.operating_hours_utc or [])
    partial = record.operating == "P"
    return StationSchedule(
        icao=record.icao,
        interval_minutes=record.metar_interval_minutes,
        operating="P" if partial else "F",
        operating_hours_utc=hours if partial else None,
        taf_type_hours=record.taf_type_hours,
    )


def list_schedules() -> list[ScheduleRecord]:
    """
    Return every stored schedule ordered by ICAO.

    Returns
    -------
    list[ScheduleRecord]
        Stored schedules.
    """
    stmt = select(station_report_schedules).order_by(station_report_schedules.c.icao)
    with get_engine().connect() as conn:
        return [_record(row) for row in conn.execute(stmt).mappings()]


def get_schedule(icao: str) -> ScheduleRecord | None:
    """
    Return the stored schedule for ``icao``.

    Parameters
    ----------
    icao : str
        Upper-case ICAO.

    Returns
    -------
    ScheduleRecord | None
        Stored schedule, or ``None``.
    """
    stmt = select(station_report_schedules).where(station_report_schedules.c.icao == icao)
    with get_engine().connect() as conn:
        row = conn.execute(stmt).mappings().first()
    return None if row is None else _record(row)


def upsert_schedule(
    *,
    icao: str,
    metar_interval_minutes: int,
    operating: str,
    operating_hours_utc: list[list[int]] | None,
    taf_type_hours: int | None,
    user_id: str,
) -> ScheduleRecord:
    """
    Create or replace the schedule for ``icao`` in one atomic upsert.

    Parameters
    ----------
    icao : str
        Upper-case ICAO.
    metar_interval_minutes : int
        30 or 60.
    operating : str
        ``F`` or ``P``.
    operating_hours_utc : list[list[int]] | None
        Hour ranges for ``P``; ``None`` for ``F``.
    taf_type_hours : int | None
        9, 24, 30 or ``None``.
    user_id : str
        Writer user id (claims ``sub``).

    Returns
    -------
    ScheduleRecord
        Stored schedule.
    """
    now = utc_now()
    values: dict[str, object] = {
        "metar_interval_minutes": metar_interval_minutes,
        "operating": operating,
        "operating_hours_utc": operating_hours_utc,
        "taf_type_hours": taf_type_hours,
        "updated_by": user_id,
        "updated_at": now,
    }
    # One INSERT ... ON CONFLICT DO UPDATE: two first saves at the same time
    # cannot both insert, so neither fails on the primary key.
    with get_engine().begin() as conn:
        upsert(
            conn,
            station_report_schedules,
            keys=("icao",),
            values={"icao": icao, "created_at": now, **values},
            changes=values,
        )
    clear_schedule_snapshot()
    return ScheduleRecord(
        icao=icao,
        metar_interval_minutes=metar_interval_minutes,
        operating=operating,
        operating_hours_utc=operating_hours_utc,
        taf_type_hours=taf_type_hours,
        updated_by=user_id,
        updated_at=now,
    )


def delete_schedule(icao: str, user_id: str) -> bool:
    """
    Delete the schedule for ``icao`` when ``user_id`` set it last.

    Parameters
    ----------
    icao : str
        Upper-case ICAO.
    user_id : str
        Caller user id.

    Returns
    -------
    bool
        True when a row was deleted.
    """
    table = station_report_schedules
    stmt = delete(table).where(table.c.icao == icao, table.c.updated_by == user_id)
    with get_engine().begin() as conn:
        deleted = conn.execute(stmt).rowcount
    clear_schedule_snapshot()
    return deleted > 0


def schedule_snapshot() -> dict[str, StationSchedule]:
    """
    Return all stored schedules as ``StationSchedule``, cached for 15 seconds.

    A database failure returns an empty map so callers fall back to the file
    registry.

    Returns
    -------
    dict[str, StationSchedule]
        ICAO to schedule.
    """
    global _snapshot
    with _snapshot_lock:
        cached = _snapshot
        if cached is not None and time.monotonic() - cached[0] < SNAPSHOT_TTL_SECONDS:
            return cached[1]
    try:
        loaded = {record.icao: to_station_schedule(record) for record in list_schedules()}
    except Exception:
        logger.exception("station schedule lookup failed; using the file registry only")
        return {}
    with _snapshot_lock:
        _snapshot = (time.monotonic(), loaded)
    return loaded


def clear_schedule_snapshot() -> None:
    """Drop the cached schedule map (after writes and in tests)."""
    global _snapshot
    with _snapshot_lock:
        _snapshot = None


__all__ = [
    "ScheduleRecord",
    "clear_schedule_snapshot",
    "delete_schedule",
    "get_schedule",
    "list_schedules",
    "schedule_snapshot",
    "to_station_schedule",
    "upsert_schedule",
]
