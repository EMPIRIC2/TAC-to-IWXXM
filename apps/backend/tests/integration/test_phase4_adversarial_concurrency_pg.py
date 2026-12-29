"""Parallel writes on Postgres keep per-user limits and never give 500 (adversarial M9) [Corpus: tests].

Runs only when ``PHASE4_PG_URL`` points at a scratch database. The test fires 30
threads at once through the HTTP routes, with a low limit so the race window
is easy to hit.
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
from sqlalchemy import create_engine
from src.routers import station_health_incidents
from src.services import station_health_db, station_incident_store
from src.services.station_health_postgres_url import sync_database_url
from src.utilities.security import verify_supabase_token

PG_URL = os.environ.get("PHASE4_PG_URL", "")
BACKEND = Path(__file__).resolve().parents[2]
THREADS = 30
LIMIT = 5

pytestmark = pytest.mark.skipif(not PG_URL, reason="PHASE4_PG_URL is not set")


@pytest.fixture
def _database(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    monkeypatch.setenv("ALEMBIC_DATABASE_URL", PG_URL)
    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND / "alembic"))
    cfg.set_main_option("path_separator", "os")
    command.upgrade(cfg, "head")
    monkeypatch.setenv("DATABASE_URL", PG_URL)
    station_health_db.reset_engine()
    eng = create_engine(sync_database_url(PG_URL) or PG_URL)
    with eng.begin() as conn:
        conn.exec_driver_sql("DELETE FROM station_incidents")
    yield
    with eng.begin() as conn:
        conn.exec_driver_sql("DELETE FROM station_incidents")
    eng.dispose()
    station_health_db.reset_engine()


def _app(caller: dict[str, str]) -> FastAPI:
    app = FastAPI()
    app.include_router(station_health_incidents.router)
    app.dependency_overrides[verify_supabase_token] = lambda: dict(caller)
    return app


def _burst(call: Callable[[TestClient, int], int]) -> Counter[int | str]:
    """Run ``call`` in 30 threads released together; return status counts.

    The app and the clients are built before the threads start, and one
    warm-up request by another user runs first: pydantic builds some schemas
    on first use, and the test client runs each request on its own event
    loop thread (uvicorn uses one loop), so a cold parallel start would test
    the test client rather than the store. A server exception is returned as
    its traceback text, so a failing count shows the cause.
    """
    caller = {"sub": "warm-up"}
    app = _app(caller)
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


@pytest.mark.usefixtures("_database")
def test_m9_open_incident_limit_holds_under_parallel_posts(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(station_incident_store, "MAX_OPEN_PER_USER", LIMIT)
    body = {"icao": "TTPP", "metric_id": "taf_timeliness", "title": "No TAF"}
    codes = _burst(lambda api, _i: api.post("/api/v1/station-health/incidents", json=body).status_code)
    assert codes == Counter({201: LIMIT, 409: THREADS - LIMIT})
    racers = [row for row in station_incident_store.list_incidents(status="open") if row.opened_by == "racer"]
    assert len(racers) == LIMIT
