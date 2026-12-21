"""Engine and helper tests for dissemination storage (FR-096, FR-097) [Corpus: tests]."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta, timezone
from uuid import uuid4

import pytest
from sqlalchemy import inspect
from src.services import dissemination_prep_db as db


def test_memory_engine_has_all_tables() -> None:
    engine = db.engine_for_url(None)
    names = set(inspect(engine).get_table_names())
    assert names == {"dissemination_station_defaults", "dissemination_contacts", "dissemination_drafts", "wis2_setups"}
    engine.dispose()


def test_postgres_url_is_normalised_without_connecting() -> None:
    engine = db.engine_for_url("postgresql+asyncpg://u:p@127.0.0.1:1/x?ssl=require")
    assert engine.url.drivername == "postgresql+psycopg"
    assert engine.url.query["sslmode"] == "require"
    engine.dispose()


def test_prep_engine_is_lazy_and_shared(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setattr(db.EngineHolder, "engine", None)
    first = db.prep_engine()
    assert db.prep_engine() is first
    assert first.url.drivername == "sqlite"


def test_iso_and_uuid_helpers() -> None:
    assert db.iso(None) is None
    assert db.iso(datetime(2026, 12, 18, 18, 2)) == "2026-12-18T18:02:00Z"
    plus_four = timezone(timedelta(hours=-4))
    assert db.iso(datetime(2026, 12, 18, 14, 2, tzinfo=plus_four)) == "2026-12-18T18:02:00Z"
    assert db.utc_now().tzinfo is UTC
    value = uuid4()
    assert db.as_uuid(value) is value
    assert db.as_uuid(str(value)) == value
