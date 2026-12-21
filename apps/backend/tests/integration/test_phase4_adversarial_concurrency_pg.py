"""Parallel writes on Postgres keep per-user limits and never give 500 (adversarial M3, M4, M9) [Corpus: tests].

Runs only when ``PHASE4_PG_URL`` points at a scratch database. Each test fires
30 threads at once through the HTTP routes. Limits are lowered so the race
window is easy to hit.
"""

from __future__ import annotations

import os
import threading
import traceback
from collections import Counter
from collections.abc import Callable, Iterator
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Engine
from src.routers import dissemination_prep as prep
from src.routers import dissemination_prep_part2 as part2
from src.routers import station_health_incidents, wis2_setup
from src.services import dissemination_prep_drafts as drafts
from src.services import dissemination_prep_store as store
from src.services import station_health_db, station_incident_store
from src.services.dissemination_prep_db import engine_for_url, prep_engine
from src.utilities.security import verify_supabase_token

PG_URL = os.environ.get("PHASE4_PG_URL", "")
BACKEND = Path(__file__).resolve().parents[2]
THREADS = 30
LIMIT = 5
D = "/api/v1/dissemination"
CONTACT = {"name": "RTH", "channel": "edis", "address": "edis@example.org", "products": ["ALL"]}

pytestmark = pytest.mark.skipif(not PG_URL, reason="PHASE4_PG_URL is not set")


@pytest.fixture
def engine(monkeypatch: pytest.MonkeyPatch) -> Iterator[Engine]:
    monkeypatch.setenv("ALEMBIC_DATABASE_URL", PG_URL)
    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND / "alembic"))
    cfg.set_main_option("path_separator", "os")
    command.upgrade(cfg, "head")
    monkeypatch.setenv("DATABASE_URL", PG_URL)
    station_health_db.reset_engine()
    eng = engine_for_url(PG_URL)
    tables = ("dissemination_drafts", "dissemination_contacts", "dissemination_station_defaults", "wis2_setups")
    with eng.begin() as conn:
        for table in (*tables, "station_incidents"):
            conn.exec_driver_sql(f"DELETE FROM {table}")
    yield eng
    with eng.begin() as conn:
        for table in (*tables, "station_incidents"):
            conn.exec_driver_sql(f"DELETE FROM {table}")
    eng.dispose()
    station_health_db.reset_engine()


def _app(engine: Engine, caller: dict[str, str]) -> FastAPI:
    app = FastAPI()
    for module in (prep, part2, wis2_setup, station_health_incidents):
        app.include_router(module.router)
    app.dependency_overrides[prep_engine] = lambda: engine
    app.dependency_overrides[verify_supabase_token] = lambda: dict(caller)
    return app


def _burst(engine: Engine, call: Callable[[TestClient, int], int]) -> Counter[int | str]:
    """Run ``call`` in 30 threads released together; return status counts.

    The app and the clients are built before the threads start, and one
    warm-up request by another user runs first: pydantic builds some schemas
    on first use, and the test client runs each request on its own event
    loop thread (uvicorn uses one loop), so a cold parallel start would test
    the test client rather than the store. A server exception is returned as
    its traceback text, so a failing count shows the cause.
    """
    caller = {"sub": "warm-up"}
    app = _app(engine, caller)
    call(TestClient(app), THREADS)
    caller["sub"] = "racer"
    clients = [TestClient(app, raise_server_exceptions=True) for _ in range(THREADS)]
    gate = threading.Barrier(THREADS)

    def worker(index: int) -> int | str:
        gate.wait()
        try:
            return call(clients[index], index)
        except Exception:  # report the server error in the assertion
            return traceback.format_exc()[-2000:]

    with ThreadPoolExecutor(max_workers=THREADS) as pool:
        return Counter(pool.map(worker, range(THREADS)))


def test_m3_contact_limit_holds_under_parallel_posts(engine: Engine, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(store, "MAX_CONTACTS", LIMIT)
    codes = _burst(engine, lambda api, _i: api.post(f"{D}/contacts", json=CONTACT).status_code)
    assert codes == Counter({201: LIMIT, 409: THREADS - LIMIT})
    assert len(store.list_contacts(engine, "racer")) == LIMIT


def test_m3_draft_limit_holds_under_parallel_posts(engine: Engine, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(drafts, "MAX_DRAFTS", LIMIT)
    codes = _burst(engine, lambda api, i: api.post(f"{D}/drafts", json={"title": f"d{i}"}).status_code)
    assert codes == Counter({201: LIMIT, 409: THREADS - LIMIT})
    assert len(drafts.list_drafts(engine, "racer")) == LIMIT


def test_m3_station_default_limit_holds_under_parallel_patches(engine: Engine, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(store, "MAX_STATIONS", LIMIT)
    codes = _burst(engine, lambda api, i: api.patch(f"{D}/station-defaults/T{i:03d}", json={}).status_code)
    assert codes == Counter({200: LIMIT, 409: THREADS - LIMIT})
    assert len(store.list_defaults(engine, "racer")) == LIMIT


def test_m4_parallel_first_saves_are_all_200(engine: Engine) -> None:
    same = _burst(engine, lambda api, _i: api.patch(f"{D}/station-defaults/TTPP", json={"cccc": "TTPP"}).status_code)
    assert same == Counter({200: THREADS})
    setup = _burst(engine, lambda api, i: api.patch("/api/v1/wis2-setup", json={"country": f"C{i}"}).status_code)
    assert setup == Counter({200: THREADS})
    assert len(store.list_defaults(engine, "racer")) == 1


def test_m9_open_incident_limit_holds_under_parallel_posts(engine: Engine, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(station_incident_store, "MAX_OPEN_PER_USER", LIMIT)
    body = {"icao": "TTPP", "metric_id": "taf_timeliness", "title": "No TAF"}
    codes = _burst(engine, lambda api, _i: api.post("/api/v1/station-health/incidents", json=body).status_code)
    assert codes == Counter({201: LIMIT, 409: THREADS - LIMIT})
    racers = [row for row in station_incident_store.list_incidents(status="open") if row.opened_by == "racer"]
    assert len(racers) == LIMIT
