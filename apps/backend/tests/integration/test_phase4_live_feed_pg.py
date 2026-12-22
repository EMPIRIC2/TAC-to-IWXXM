"""Postgres: migration 20261218_0040 and cache ``received_at`` (FR-090, D-027). [Corpus: tests]

Runs only when ``PHASE4_PG_URL`` points at an empty scratch database.
"""

from __future__ import annotations

import os
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.config import Config
from src.services.live_map_cache import LiveMapCache, LiveMapReport, engine_for_url

PG_URL = os.environ.get("PHASE4_PG_URL", "").strip()
pytestmark = pytest.mark.skipif(not PG_URL, reason="PHASE4_PG_URL is not set")
BACKEND = Path(__file__).resolve().parents[2]


def _alembic(monkeypatch: pytest.MonkeyPatch) -> Config:
    monkeypatch.setenv("ALEMBIC_DATABASE_URL", PG_URL)
    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND / "alembic"))
    cfg.set_main_option("path_separator", "os")
    return cfg


def _columns(engine: sa.Engine) -> set[str]:
    return {col["name"] for col in sa.inspect(engine).get_columns("live_map_reports")}


@pytest.fixture
def migrated(monkeypatch: pytest.MonkeyPatch) -> Iterator[tuple[Config, sa.Engine]]:
    cfg = _alembic(monkeypatch)
    command.upgrade(cfg, "head")
    engine = engine_for_url(PG_URL)
    yield cfg, engine
    engine.dispose()
    command.downgrade(cfg, "20261218_0014")


def test_upgrade_adds_and_downgrade_drops_received_at(migrated: tuple[Config, sa.Engine]) -> None:
    cfg, engine = migrated
    assert "received_at" in _columns(engine)
    command.downgrade(cfg, "20261218_0014")
    assert "received_at" not in _columns(engine)
    command.upgrade(cfg, "head")
    assert "received_at" in _columns(engine)


def test_cache_writes_received_at_on_postgres(migrated: tuple[Config, sa.Engine]) -> None:
    _cfg, engine = migrated
    with engine.begin() as conn:
        conn.execute(sa.text("DELETE FROM live_map_reports"))
    cache = LiveMapCache(engine)
    report = LiveMapReport(
        place_key="TTPP",
        product="metar",
        observed_at=datetime.now(UTC) - timedelta(minutes=5),
        tac="METAR TTPP 111800Z 09012KT 9999 FEW022 31/24 Q1013 NOSIG=",
        latitude=10.6,
        longitude=-61.3,
    )
    before = datetime.now(UTC) - timedelta(seconds=5)
    cache.store(report)
    world = {"west": -180.0, "south": -90.0, "east": 180.0, "north": 90.0, "products": {"metar"}}
    first = cache.query(**world)[0]["reports"][0]["received_at"]
    assert first is not None
    assert datetime.fromisoformat(first) >= before
    cache.store(report)
    assert cache.query(**world)[0]["reports"][0]["received_at"] == first
    with engine.begin() as conn:
        conn.execute(
            sa.text(
                "INSERT INTO live_map_reports (place_key, product, observed_at, tac) "
                "VALUES ('TBPB', 'metar', :obs, 'METAR TBPB=')"
            ),
            {"obs": datetime.now(UTC).isoformat()},
        )
        default = conn.execute(sa.text("SELECT received_at FROM live_map_reports WHERE place_key = 'TBPB'")).scalar()
    assert default is not None
