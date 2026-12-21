"""Store for the station incident log (FR-095).

Anyone may read the log. Signed-in users open incidents; only the user who
opened an incident may change, close or reopen it. Incidents are never
deleted. [Corpus: fr FR-095] [Corpus: api]
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import datetime, time
from typing import Final, cast

from sqlalchemy import Connection, case, func, insert, select, update
from sqlalchemy.engine import RowMapping

from src.services.dissemination_prep_db import lock_user
from src.services.station_health_db import as_utc, get_engine, station_incidents, utc_now

MAX_LIST: Final[int] = 500
MAX_OPEN_PER_USER: Final[int] = 20
MAX_PER_DAY: Final[int] = 200
OPEN_LIMIT_TEXT: Final[str] = f"You can have up to {MAX_OPEN_PER_USER} open incidents. Close one to open another."
DAY_LIMIT_TEXT: Final[str] = f"You can open up to {MAX_PER_DAY} incidents a day (UTC). Try again tomorrow."


class IncidentLimitError(Exception):
    """
    Raised when a user reaches an incident limit (HTTP 409).

    Attributes
    ----------
    args : tuple[object, ...]
        Exception arguments; the first is the message.
    """


def _check_limits(conn: Connection, user_id: str, now: datetime, *, new: bool) -> None:
    """
    Raise when one more open incident would pass a per-user limit.

    Call inside the write transaction after ``lock_user``.

    Parameters
    ----------
    conn : Connection
        Connection inside a transaction.
    user_id : str
        Caller user id.
    now : datetime
        Current UTC time.
    new : bool
        ``True`` for a new incident (the daily limit applies too).

    Raises
    ------
    IncidentLimitError
        When the open or the daily limit is reached.
    """
    table = station_incidents
    mine = table.c.opened_by == user_id
    open_count = conn.execute(select(func.count()).where(mine, table.c.status == "open")).scalar_one()
    if int(open_count) >= MAX_OPEN_PER_USER:
        raise IncidentLimitError(OPEN_LIMIT_TEXT)
    if not new:
        return
    day_start = datetime.combine(now.date(), time(0), tzinfo=now.tzinfo)
    day_count = conn.execute(select(func.count()).where(mine, table.c.opened_at >= day_start)).scalar_one()
    if int(day_count) >= MAX_PER_DAY:
        raise IncidentLimitError(DAY_LIMIT_TEXT)


@dataclass(frozen=True, slots=True)
class IncidentRecord:
    """
    One stored incident.

    Attributes
    ----------
    id : uuid.UUID
        Incident id.
    icao : str
        Station ICAO.
    metric_id : str
        Metric the incident is about.
    title : str
        Short title.
    detail : str
        What happened.
    corrective_action : str
        What was done about it.
    status : str
        ``open`` or ``closed``.
    opened_by : str
        User id of the opener.
    opened_at : datetime
        Open time (UTC).
    closed_at : datetime | None
        Close time (UTC), or ``None`` while open.
    """

    id: uuid.UUID
    icao: str
    metric_id: str
    title: str
    detail: str
    corrective_action: str
    status: str
    opened_by: str
    opened_at: datetime
    closed_at: datetime | None


def _record(row: RowMapping) -> IncidentRecord:
    """
    Map a database row to an ``IncidentRecord``.

    Parameters
    ----------
    row : RowMapping
        Selected row.

    Returns
    -------
    IncidentRecord
        Typed record.
    """
    # opened_at is NOT NULL in the table.
    opened_at = cast(datetime, as_utc(row["opened_at"]))
    return IncidentRecord(
        id=row["id"],
        icao=str(row["icao"]),
        metric_id=str(row["metric"]),
        title=str(row["title"]),
        detail=str(row["detail"]),
        corrective_action=str(row["corrective_action"]),
        status=str(row["status"]),
        opened_by=str(row["opened_by"]),
        opened_at=opened_at,
        closed_at=as_utc(row["closed_at"]),
    )


def list_incidents(*, status: str = "all", icao: str | None = None, limit: int = MAX_LIST) -> list[IncidentRecord]:
    """
    Return incidents: open ones first, then newest first.

    Open incidents come first so a cut at ``limit`` never hides one.

    Parameters
    ----------
    status : str
        ``open``, ``closed`` or ``all``.
    icao : str | None
        Optional upper-case ICAO filter.
    limit : int
        Maximum rows (capped at 500).

    Returns
    -------
    list[IncidentRecord]
        Matching incidents.
    """
    table = station_incidents
    open_first = case((table.c.status == "open", 0), else_=1)
    stmt = select(table).order_by(open_first, table.c.opened_at.desc(), table.c.id)
    if status != "all":
        stmt = stmt.where(table.c.status == status)
    if icao:
        stmt = stmt.where(table.c.icao == icao)
    stmt = stmt.limit(max(1, min(limit, MAX_LIST)))
    with get_engine().connect() as conn:
        return [_record(row) for row in conn.execute(stmt).mappings()]


def open_counts_by_icao() -> dict[str, int]:
    """
    Count open incidents per station.

    Returns
    -------
    dict[str, int]
        ICAO to open incident count.
    """
    table = station_incidents
    stmt = select(table.c.icao, func.count()).where(table.c.status == "open").group_by(table.c.icao)
    with get_engine().connect() as conn:
        return {str(icao): int(count) for icao, count in conn.execute(stmt).all()}


def get_incident(incident_id: uuid.UUID) -> IncidentRecord | None:
    """
    Return one incident by id.

    Parameters
    ----------
    incident_id : uuid.UUID
        Incident id.

    Returns
    -------
    IncidentRecord | None
        Incident, or ``None``.
    """
    stmt = select(station_incidents).where(station_incidents.c.id == incident_id)
    with get_engine().connect() as conn:
        row = conn.execute(stmt).mappings().first()
    return None if row is None else _record(row)


def create_incident(
    *,
    icao: str,
    metric_id: str,
    title: str,
    detail: str,
    corrective_action: str,
    user_id: str,
) -> IncidentRecord:
    """
    Open a new incident.

    Parameters
    ----------
    icao : str
        Upper-case ICAO.
    metric_id : str
        One of the nine metric ids.
    title : str
        Title (1-160 characters).
    detail : str
        Detail text.
    corrective_action : str
        Corrective action text.
    user_id : str
        Opener user id (claims ``sub``).

    Returns
    -------
    IncidentRecord
        Stored incident.

    Raises
    ------
    IncidentLimitError
        When the caller has 20 open incidents or opened 200 today.
    """
    now = utc_now()
    new_id = uuid.uuid4()
    values = {
        "id": new_id,
        "icao": icao,
        "metric": metric_id,
        "title": title,
        "detail": detail,
        "corrective_action": corrective_action,
        "status": "open",
        "opened_by": user_id,
        "opened_at": now,
        "updated_at": now,
    }
    with get_engine().begin() as conn:
        lock_user(conn, user_id)
        _check_limits(conn, user_id, now, new=True)
        conn.execute(insert(station_incidents).values(**values))
    return IncidentRecord(
        id=new_id,
        icao=icao,
        metric_id=metric_id,
        title=title,
        detail=detail,
        corrective_action=corrective_action,
        status="open",
        opened_by=user_id,
        opened_at=now,
        closed_at=None,
    )


def update_incident(
    incident_id: uuid.UUID,
    *,
    user_id: str,
    changes: dict[str, str],
) -> IncidentRecord | None:
    """
    Change an incident the caller opened.

    ``changes`` may hold ``detail``, ``corrective_action`` and ``status``.
    Closing sets ``closed_by`` and ``closed_at``; reopening clears them.

    Parameters
    ----------
    incident_id : uuid.UUID
        Incident id.
    user_id : str
        Caller user id.
    changes : dict[str, str]
        Field changes.

    Returns
    -------
    IncidentRecord | None
        Updated incident, or ``None`` when absent or opened by someone else.

    Raises
    ------
    IncidentLimitError
        When a reopen would pass the open incident limit.
    """
    current = get_incident(incident_id)
    if current is None or current.opened_by != user_id:
        return None
    now = utc_now()
    values: dict[str, object] = {"updated_at": now}
    for key in ("detail", "corrective_action"):
        if key in changes:
            values[key] = changes[key]
    status = changes.get("status")
    if status == "closed" and current.status != "closed":
        values.update(status="closed", closed_by=user_id, closed_at=now)
    reopen = status == "open" and current.status != "open"
    if reopen:
        values.update(status="open", closed_by=None, closed_at=None)
    table = station_incidents
    with get_engine().begin() as conn:
        if reopen:
            lock_user(conn, user_id)
            _check_limits(conn, user_id, now, new=False)
        conn.execute(update(table).where(table.c.id == incident_id).values(**values))
    return get_incident(incident_id)


__all__ = [
    "MAX_LIST",
    "MAX_OPEN_PER_USER",
    "MAX_PER_DAY",
    "IncidentLimitError",
    "IncidentRecord",
    "create_incident",
    "get_incident",
    "list_incidents",
    "open_counts_by_icao",
    "update_incident",
]
