"""Owner-scoped storage for station defaults and the address book (FR-096).

Every query filters on ``user_id`` (Auth ``sub``), so one operator never sees
another operator's rows [Corpus: api] [Corpus: tech-spec TR-13..TR-16].
``last_sent_at`` stays ``None``: nothing is sent [Corpus: dissemination-posture].
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Final
from uuid import UUID, uuid4

from sqlalchemy import Engine, RowMapping, delete, func, insert, select, update

from .dissemination_prep_db import as_uuid, contacts, drafts, iso, lock_user, station_defaults, upsert, utc_now

MAX_STATIONS: Final[int] = 200
MAX_CONTACTS: Final[int] = 200


class LimitReachedError(Exception):
    """
    Raised when a per-user row limit is reached (HTTP 409).

    Attributes
    ----------
    args : tuple[object, ...]
        Exception arguments; the first is the message.
    """


@dataclass(frozen=True)
class StationDefault:
    """One station's bulletin defaults.

    Attributes
    ----------
    icao : str
        Station.
    metar_ttaaii : str | None
        METAR heading start.
    taf_ttaaii : str | None
        TAF heading start.
    cccc : str | None
        Originator.
    updated_at : str | None
        ISO time of the last change.
    """

    icao: str
    metar_ttaaii: str | None
    taf_ttaaii: str | None
    cccc: str | None
    updated_at: str | None


def _default_row(row: RowMapping) -> StationDefault:
    """Map a database row to ``StationDefault``.

    Parameters
    ----------
    row : RowMapping
        Database row.

    Returns
    -------
    StationDefault
        Value object.
    """
    data = row
    return StationDefault(
        icao=str(data["icao"]),
        metar_ttaaii=data["metar_ttaaii"],
        taf_ttaaii=data["taf_ttaaii"],
        cccc=data["cccc"],
        updated_at=iso(data["updated_at"]),
    )


def list_defaults(engine: Engine, user_id: str) -> list[StationDefault]:
    """List the caller's station defaults by ICAO.

    Parameters
    ----------
    engine : Engine
        Database.
    user_id : str
        Owner.

    Returns
    -------
    list[StationDefault]
        Rows in ICAO order.
    """
    stmt = select(station_defaults).where(station_defaults.c.user_id == user_id).order_by(station_defaults.c.icao)
    with engine.connect() as conn:
        return [_default_row(row) for row in conn.execute(stmt).mappings()]


def get_default(engine: Engine, user_id: str, icao: str) -> StationDefault | None:
    """Return one station default, or ``None``.

    Parameters
    ----------
    engine : Engine
        Database.
    user_id : str
        Owner.
    icao : str
        Station.

    Returns
    -------
    StationDefault | None
        Row, when present.
    """
    stmt = select(station_defaults).where(station_defaults.c.user_id == user_id, station_defaults.c.icao == icao)
    with engine.connect() as conn:
        row = conn.execute(stmt).mappings().first()
    return None if row is None else _default_row(row)


def upsert_default(engine: Engine, user_id: str, icao: str, changes: dict[str, str | None]) -> StationDefault:
    """Create or change one station default.

    Parameters
    ----------
    engine : Engine
        Database.
    user_id : str
        Owner.
    icao : str
        Station.
    changes : dict[str, str | None]
        Fields to set (only keys the caller sent).

    Returns
    -------
    StationDefault
        Stored row.

    Raises
    ------
    LimitReachedError
        When a new station would pass ``MAX_STATIONS``.
    """
    now = utc_now()
    key = (station_defaults.c.user_id == user_id, station_defaults.c.icao == icao)
    with engine.begin() as conn:
        lock_user(conn, user_id)
        if conn.execute(select(station_defaults.c.icao).where(*key)).first() is None:
            count_stmt = select(func.count()).select_from(station_defaults).where(station_defaults.c.user_id == user_id)
            if int(conn.execute(count_stmt).scalar_one()) >= MAX_STATIONS:
                raise LimitReachedError
        row = {"metar_ttaaii": None, "taf_ttaaii": None, "cccc": None, **changes}
        upsert(
            conn,
            station_defaults,
            keys=("user_id", "icao"),
            values={"user_id": user_id, "icao": icao, "updated_at": now, **row},
            changes={**changes, "updated_at": now},
        )
    stored = get_default(engine, user_id, icao)
    assert stored is not None  # written in the transaction above
    return stored


def delete_default(engine: Engine, user_id: str, icao: str) -> bool:
    """Delete one station default.

    Parameters
    ----------
    engine : Engine
        Database.
    user_id : str
        Owner.
    icao : str
        Station.

    Returns
    -------
    bool
        ``True`` when a row was deleted.
    """
    stmt = delete(station_defaults).where(station_defaults.c.user_id == user_id, station_defaults.c.icao == icao)
    with engine.begin() as conn:
        return conn.execute(stmt).rowcount > 0


def _contact_row(row: RowMapping) -> dict[str, object]:
    """Map a contact row to its JSON shape.

    Parameters
    ----------
    row : RowMapping
        Database row.

    Returns
    -------
    dict[str, object]
        Contact body.
    """
    data = row
    return {
        "id": str(as_uuid(data["id"])),
        "name": data["name"],
        "channel": data["channel"],
        "address": data["address"],
        "products": list(data["products"]),
        "last_sent_at": None,
        "created_at": iso(data["created_at"]),
        "updated_at": iso(data["updated_at"]),
    }


def list_contacts(engine: Engine, user_id: str) -> list[dict[str, object]]:
    """List the caller's contacts by name.

    Parameters
    ----------
    engine : Engine
        Database.
    user_id : str
        Owner.

    Returns
    -------
    list[dict[str, object]]
        Contacts.
    """
    stmt = select(contacts).where(contacts.c.user_id == user_id).order_by(contacts.c.name, contacts.c.created_at)
    with engine.connect() as conn:
        return [_contact_row(row) for row in conn.execute(stmt).mappings()]


def get_contact(engine: Engine, user_id: str, contact_id: UUID) -> dict[str, object] | None:
    """Return one of the caller's contacts, or ``None``.

    Parameters
    ----------
    engine : Engine
        Database.
    user_id : str
        Owner.
    contact_id : UUID
        Contact id.

    Returns
    -------
    dict[str, object] | None
        Contact, when the caller owns it.
    """
    stmt = select(contacts).where(contacts.c.user_id == user_id, contacts.c.id == contact_id)
    with engine.connect() as conn:
        row = conn.execute(stmt).mappings().first()
    return None if row is None else _contact_row(row)


def create_contact(engine: Engine, user_id: str, values: dict[str, object]) -> dict[str, object]:
    """Store a new contact.

    Parameters
    ----------
    engine : Engine
        Database.
    user_id : str
        Owner.
    values : dict[str, object]
        Checked ``name``, ``channel``, ``address`` and ``products``.

    Returns
    -------
    dict[str, object]
        Stored contact.

    Raises
    ------
    LimitReachedError
        When the caller already has ``MAX_CONTACTS`` contacts.
    """
    new_id = uuid4()
    now = utc_now()
    with engine.begin() as conn:
        lock_user(conn, user_id)
        count_stmt = select(func.count()).select_from(contacts).where(contacts.c.user_id == user_id)
        if int(conn.execute(count_stmt).scalar_one()) >= MAX_CONTACTS:
            raise LimitReachedError
        conn.execute(
            insert(contacts).values(
                id=new_id, user_id=user_id, last_sent_at=None, created_at=now, updated_at=now, **values
            )
        )
    stored = get_contact(engine, user_id, new_id)
    assert stored is not None  # written in the transaction above
    return stored


def update_contact(
    engine: Engine, user_id: str, contact_id: UUID, values: dict[str, object]
) -> dict[str, object] | None:
    """Replace a contact's fields.

    Parameters
    ----------
    engine : Engine
        Database.
    user_id : str
        Owner.
    contact_id : UUID
        Contact id.
    values : dict[str, object]
        Checked full contact fields.

    Returns
    -------
    dict[str, object] | None
        Stored contact, or ``None`` when the caller does not own it.
    """
    stmt = (
        update(contacts)
        .where(contacts.c.user_id == user_id, contacts.c.id == contact_id)
        .values(**values, updated_at=utc_now())
    )
    with engine.begin() as conn:
        changed = conn.execute(stmt).rowcount > 0
    return get_contact(engine, user_id, contact_id) if changed else None


def delete_contact(engine: Engine, user_id: str, contact_id: UUID) -> bool:
    """Delete one of the caller's contacts and clear it from the caller's drafts.

    Parameters
    ----------
    engine : Engine
        Database.
    user_id : str
        Owner.
    contact_id : UUID
        Contact id.

    Returns
    -------
    bool
        ``True`` when a row was deleted.
    """
    stmt = delete(contacts).where(contacts.c.user_id == user_id, contacts.c.id == contact_id)
    with engine.begin() as conn:
        if conn.execute(stmt).rowcount == 0:
            return False
        rows = conn.execute(select(drafts.c.id, drafts.c.payload).where(drafts.c.user_id == user_id)).all()
        for draft_id, payload in rows:
            if dict(payload).get("contact_id") == str(contact_id):
                cleared = {**dict(payload), "contact_id": None}
                conn.execute(update(drafts).where(drafts.c.id == draft_id).values(payload=cleared))
    return True


__all__ = [
    "MAX_CONTACTS",
    "MAX_STATIONS",
    "LimitReachedError",
    "StationDefault",
    "create_contact",
    "delete_contact",
    "delete_default",
    "get_contact",
    "get_default",
    "list_contacts",
    "list_defaults",
    "update_contact",
    "upsert_default",
]
