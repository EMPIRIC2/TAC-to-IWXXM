"""Postgres: migration 20261218_0041 and the schedule / incident stores (FR-094, FR-095). [Corpus: tests]

Runs only when ``PHASE4_PG_URL`` points at an empty scratch database.
"""

from __future__ import annotations

import os
import uuid
from collections.abc import Iterator
from pathlib import Path

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.config import Config
from src.services import station_health_db, station_incident_store, station_schedule_store
from src.services.station_health_schedule import clear_schedule_cache, get_station_schedule

PG_URL = os.environ.get("PHASE4_PG_URL", "").strip()
pytestmark = pytest.mark.skipif(not PG_URL, reason="PHASE4_PG_URL is not set")
BACKEND = Path(__file__).resolve().parents[2]
TABLES = {"station_report_schedules", "station_incidents"}


def _alembic(monkeypatch: pytest.MonkeyPatch) -> Config:
    monkeypatch.setenv("ALEMBIC_DATABASE_URL", PG_URL)
    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND / "alembic"))
    cfg.set_main_option("path_separator", "os")
    return cfg


def _tables() -> set[str]:
    engine = sa.create_engine(PG_URL)
    try:
        return set(sa.inspect(engine).get_table_names())
    finally:
        engine.dispose()


@pytest.fixture
def migrated(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Iterator[Config]:
    cfg = _alembic(monkeypatch)
    command.upgrade(cfg, "head")
    monkeypatch.setenv("DATABASE_URL", PG_URL)
    monkeypatch.setenv("STATION_HEALTH_SCHEDULE_PATH", str(tmp_path / "none.json"))
    station_health_db.reset_engine()
    clear_schedule_cache()
    with station_health_db.get_engine().begin() as conn:
        conn.execute(sa.text("DELETE FROM station_incidents"))
        conn.execute(sa.text("DELETE FROM station_report_schedules"))
    yield cfg
    station_health_db.reset_engine()
    clear_schedule_cache()


def test_downgrade_drops_and_upgrade_restores_tables(migrated: Config) -> None:
    assert _tables() >= TABLES
    station_health_db.reset_engine()
    command.downgrade(migrated, "20261218_0040")
    assert not TABLES & _tables()
    command.upgrade(migrated, "head")
    assert _tables() >= TABLES


def test_schedule_round_trip_on_postgres(migrated: Config) -> None:
    _ = migrated
    stored = station_schedule_store.upsert_schedule(
        icao="TTPP",
        metar_interval_minutes=30,
        operating="P",
        operating_hours_utc=[[8, 17]],
        taf_type_hours=None,
        user_id="u1",
    )
    loaded = station_schedule_store.get_schedule("TTPP")
    assert loaded is not None
    assert loaded.operating_hours_utc == [[8, 17]]
    assert loaded.taf_type_hours is None
    assert loaded.updated_at is not None
    assert loaded.updated_at.tzinfo is not None
    assert stored.updated_by == "u1"
    station_schedule_store.upsert_schedule(
        icao="TTPP", metar_interval_minutes=60, operating="F", operating_hours_utc=None, taf_type_hours=24, user_id="u2"
    )
    assert [item.updated_by for item in station_schedule_store.list_schedules()] == ["u2"]
    schedule = get_station_schedule("TTPP")
    assert schedule is not None
    assert schedule.interval_minutes == 60
    assert station_schedule_store.delete_schedule("TTPP", "u1") is False
    assert station_schedule_store.delete_schedule("TTPP", "u2") is True
    assert station_schedule_store.get_schedule("TTPP") is None
    with pytest.raises(sa.exc.IntegrityError), station_health_db.get_engine().begin() as conn:
        conn.execute(
            sa.text(
                "INSERT INTO station_report_schedules (icao, metar_interval_minutes, operating, updated_by) "
                "VALUES ('TBPB', 15, 'F', 'u')"
            )
        )


def test_incident_round_trip_on_postgres(migrated: Config) -> None:
    _ = migrated
    item = station_incident_store.create_incident(
        icao="TTPP", metric_id="taf_timeliness", title="No TAF", detail="d", corrective_action="", user_id="u1"
    )
    assert isinstance(item.id, uuid.UUID)
    assert station_incident_store.update_incident(item.id, user_id="u2", changes={"status": "closed"}) is None
    closed = station_incident_store.update_incident(item.id, user_id="u1", changes={"status": "closed"})
    assert closed is not None
    assert closed.status == "closed"
    assert closed.closed_at is not None
    assert station_incident_store.open_counts_by_icao() == {}
    reopened = station_incident_store.update_incident(item.id, user_id="u1", changes={"status": "open"})
    assert reopened is not None
    assert reopened.closed_at is None
    assert [row.id for row in station_incident_store.list_incidents(status="open", icao="TTPP")] == [item.id]
    assert station_incident_store.open_counts_by_icao() == {"TTPP": 1}
