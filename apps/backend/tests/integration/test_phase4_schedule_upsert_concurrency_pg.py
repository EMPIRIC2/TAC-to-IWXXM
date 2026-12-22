"""Postgres: parallel first saves of one station schedule all succeed (no primary-key 500). [Corpus: tests]

Runs only when ``PHASE4_PG_URL`` points at a scratch database.
[Corpus: api] [Corpus: fr FR-094]
"""

from __future__ import annotations

import os
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Barrier

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.config import Config
from src.services import station_health_db, station_schedule_store
from src.services.station_health_schedule import clear_schedule_cache

PG_URL = os.environ.get("PHASE4_PG_URL", "").strip()
pytestmark = pytest.mark.skipif(not PG_URL, reason="PHASE4_PG_URL is not set")
BACKEND = Path(__file__).resolve().parents[2]
WRITERS = 16
ROUNDS = 10
ICAOS = [f"TZ{n:02d}" for n in range(ROUNDS)]


@pytest.fixture
def migrated(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Iterator[None]:
    monkeypatch.setenv("ALEMBIC_DATABASE_URL", PG_URL)
    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND / "alembic"))
    cfg.set_main_option("path_separator", "os")
    command.upgrade(cfg, "head")
    monkeypatch.setenv("DATABASE_URL", PG_URL)
    monkeypatch.setenv("STATION_HEALTH_SCHEDULE_PATH", str(tmp_path / "none.json"))
    station_health_db.reset_engine()
    clear_schedule_cache()
    with station_health_db.get_engine().begin() as conn:
        conn.execute(sa.text("DELETE FROM station_report_schedules WHERE icao LIKE 'TZ%'"))
    yield
    with station_health_db.get_engine().begin() as conn:
        conn.execute(sa.text("DELETE FROM station_report_schedules WHERE icao LIKE 'TZ%'"))
    station_health_db.reset_engine()
    clear_schedule_cache()


@pytest.mark.usefixtures("migrated")
@pytest.mark.parametrize("icao", ICAOS)
def test_parallel_first_saves_all_succeed(icao: str) -> None:
    barrier = Barrier(WRITERS)

    def _save(n: int) -> str:
        barrier.wait()
        return station_schedule_store.upsert_schedule(
            icao=icao,
            metar_interval_minutes=30 if n % 2 else 60,
            operating="F",
            operating_hours_utc=None,
            taf_type_hours=24,
            user_id=f"u{n}",
        ).updated_by

    with ThreadPoolExecutor(max_workers=WRITERS) as pool:
        results = list(pool.map(_save, range(WRITERS)))
    assert sorted(results) == sorted(f"u{n}" for n in range(WRITERS))
    with station_health_db.get_engine().connect() as conn:
        count = conn.execute(
            sa.text("SELECT count(*) FROM station_report_schedules WHERE icao = :icao"), {"icao": icao}
        ).scalar_one()
    assert count == 1
