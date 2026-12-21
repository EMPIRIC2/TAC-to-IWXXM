"""Station schedule store: one atomic upsert per save (finding: parallel first saves 500). [Corpus: tests]

[Corpus: api] [Corpus: fr FR-094]
"""

from __future__ import annotations

from typing import Any

import pytest
import sqlalchemy as sa
from phase4_station_health_support import fresh_db
from sqlalchemy import event
from src.services import station_health_db, station_schedule_store

_ = fresh_db


def _save(user_id: str, interval: int = 30) -> station_schedule_store.ScheduleRecord:
    return station_schedule_store.upsert_schedule(
        icao="TTPP",
        metar_interval_minutes=interval,
        operating="F",
        operating_hours_utc=None,
        taf_type_hours=24,
        user_id=user_id,
    )


def _rows() -> list[Any]:
    table = station_health_db.station_report_schedules
    with station_health_db.get_engine().connect() as conn:
        return list(conn.execute(sa.select(table)).mappings())


@pytest.mark.usefixtures("fresh_db")
def test_upsert_is_one_statement_without_a_select_first() -> None:
    statements: list[str] = []
    engine = station_health_db.get_engine()

    def _log(_conn: Any, _cursor: Any, statement: str, *_args: Any) -> None:
        statements.append(statement.strip().split()[0].upper())

    event.listen(engine, "before_cursor_execute", _log)
    try:
        _save("u1")
    finally:
        event.remove(engine, "before_cursor_execute", _log)
    assert statements == ["INSERT"]


@pytest.mark.usefixtures("fresh_db")
def test_second_save_updates_the_row_and_keeps_created_at() -> None:
    first = _save("u1")
    created = _rows()[0]["created_at"]
    second = _save("u2", interval=60)
    rows = _rows()
    assert len(rows) == 1
    assert rows[0]["created_at"] == created
    assert rows[0]["metar_interval_minutes"] == 60
    assert rows[0]["updated_by"] == "u2"
    assert second.updated_by == "u2"
    assert first.updated_by == "u1"
    loaded = station_schedule_store.get_schedule("TTPP")
    assert loaded is not None
    assert loaded.metar_interval_minutes == 60
