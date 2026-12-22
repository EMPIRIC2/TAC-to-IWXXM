"""Shared fixtures for the phase 4 Station health unit tests. [Corpus: tests]"""

from __future__ import annotations

from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from src.routers import (
    station_health_audit,
    station_health_incidents,
    station_health_overview,
    station_health_schedules,
)
from src.services import station_health_db, station_schedule_store
from src.services.station_health_schedule import clear_schedule_cache
from src.services.station_health_store import StationHealthStore, set_station_health_store
from src.services.station_health_types import StationMeta, StationRecord
from src.services.station_health_verdict_config import clear_verdict_config_cache
from src.utilities.security import verify_optional_supabase_token, verify_supabase_token


def make_record(
    icao: str,
    product: str = "metar",
    *,
    minutes_ago: int = 30,
    convert_ok: bool | None = True,
    issue_codes: tuple[str, ...] = (),
    lint_warning_count: int = 0,
    lint_error_count: int = 0,
) -> StationRecord:
    now = datetime.now(UTC)
    observed = now - timedelta(minutes=minutes_ago)
    return StationRecord(
        icao=icao,
        product=product,
        observed_at=observed,
        ingested_at=observed,
        tac_text=f"{product.upper()} {icao} 010000Z 09010KT 9999 FEW020 30/22 Q1012=",
        source="ingest",
        solidus_count=0,
        missing_digit_count=0,
        lint_error_count=lint_error_count,
        lint_warning_count=lint_warning_count,
        convert_ok=convert_ok,
        character_count=40,
        issue_codes=issue_codes,
    )


def seed_store(store: StationHealthStore, records: list[StationRecord], names: dict[str, str] | None = None) -> None:
    for row in records:
        store._stations.setdefault(row.icao, StationMeta(icao=row.icao, name=(names or {}).get(row.icao)))
        store._records.append(row)


@pytest.fixture
def fresh_db(monkeypatch: pytest.MonkeyPatch, tmp_path: Any) -> Iterator[None]:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("STATION_HEALTH_SCHEDULE_PATH", str(tmp_path / "no-schedules.json"))
    station_health_db.reset_engine()
    clear_schedule_cache()
    clear_verdict_config_cache()
    yield
    station_health_db.reset_engine()
    clear_schedule_cache()
    clear_verdict_config_cache()


@pytest.fixture
def memory_store(fresh_db: None) -> Iterator[StationHealthStore]:
    store = StationHealthStore()
    set_station_health_store(store)
    yield store
    set_station_health_store(None)


def build_app() -> FastAPI:
    app = FastAPI()
    app.include_router(station_health_audit.router)
    app.include_router(station_health_overview.router)
    app.include_router(station_health_schedules.router)
    app.include_router(station_health_incidents.router)
    return app


class Clients:
    """Guest client plus helpers to sign in as a user."""

    def __init__(self, app: FastAPI) -> None:
        self.app = app
        self.client = TestClient(app)

    def as_user(self, sub: str | None) -> TestClient:
        if sub is None:
            self.app.dependency_overrides.clear()
            return self.client
        claims = {"sub": sub}
        self.app.dependency_overrides[verify_supabase_token] = lambda: claims
        self.app.dependency_overrides[verify_optional_supabase_token] = lambda: claims
        return self.client


@pytest.fixture
def clients(memory_store: StationHealthStore) -> Clients:
    _ = station_schedule_store
    return Clients(build_app())
