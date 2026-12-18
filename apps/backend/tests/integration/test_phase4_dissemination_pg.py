"""Postgres round trip for the dissemination and WIS2 setup tables (FR-096, FR-097) [Corpus: tests].

Runs only when ``PHASE4_PG_URL`` points at an empty scratch database. Upgrades
to head, round-trips every table through the stores and the HTTP routes,
downgrades to ``20261218_0041`` (tables gone) and upgrades again.
"""

from __future__ import annotations

import os
from collections.abc import Iterator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Engine, inspect
from src.routers import dissemination_prep as prep
from src.routers import dissemination_prep_part2 as part2
from src.routers import wis2_setup as wis2
from src.services import dissemination_prep_drafts as drafts
from src.services import dissemination_prep_store as store
from src.services import wis2_setup_store as setup
from src.services.dissemination_prep_db import engine_for_url, prep_engine
from src.utilities.security import verify_supabase_token

PG_URL = os.environ.get("PHASE4_PG_URL", "")
BACKEND = Path(__file__).resolve().parents[2]
TABLES = {"dissemination_station_defaults", "dissemination_contacts", "dissemination_drafts", "wis2_setups"}

pytestmark = pytest.mark.skipif(not PG_URL, reason="PHASE4_PG_URL is not set")


def _alembic(monkeypatch: pytest.MonkeyPatch) -> Config:
    monkeypatch.setenv("ALEMBIC_DATABASE_URL", PG_URL)
    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND / "alembic"))
    cfg.set_main_option("path_separator", "os")
    return cfg


@pytest.fixture
def pg(monkeypatch: pytest.MonkeyPatch) -> Iterator[tuple[Engine, Config]]:
    cfg = _alembic(monkeypatch)
    command.upgrade(cfg, "head")
    engine = engine_for_url(PG_URL)
    yield engine, cfg
    with engine.begin() as conn:
        for table in (
            "dissemination_drafts",
            "dissemination_contacts",
            "dissemination_station_defaults",
            "wis2_setups",
        ):
            conn.exec_driver_sql(f"DELETE FROM {table}")
    engine.dispose()


def _tables(engine: Engine) -> set[str]:
    return set(inspect(engine).get_table_names()) & TABLES


def test_round_trip_each_table(pg: tuple[Engine, Config]) -> None:
    engine, _cfg = pg
    assert _tables(engine) == TABLES
    row = store.upsert_default(engine, "u1", "TTPP", {"metar_ttaaii": "SATD31", "taf_ttaaii": "FTTD31"})
    assert row.cccc is None
    assert row.updated_at is not None
    assert row.updated_at.endswith("Z")
    assert store.list_defaults(engine, "u2") == []
    contact = store.create_contact(
        engine,
        "u1",
        {"name": "CMO", "channel": "wis2", "address": "https://wis2.example.org", "products": ["METAR", "TAF"]},
    )
    assert contact["products"] == ["METAR", "TAF"]
    assert contact["last_sent_at"] is None
    payload: dict[str, object] = {
        "title": "Draft",
        "reports": [{"product": "METAR", "tac": "METAR TTPP 111800Z 09012KT 9999 FEW022 31/24 Q1013 NOSIG="}],
        "format": "both",
        "heading": {"t1t2": "SA", "a1a2": "TD", "ii": "31", "cccc": "TTPP", "yygggg": "111800", "bbb": None},
        "overrides": [],
        "channel": "wis2",
        "contact_id": contact["id"],
        "topic": None,
        "subject": None,
    }
    draft = drafts.create_draft(engine, "u1", payload)
    assert draft["heading_tac"] == "SATD31 TTPP 111800"
    assert drafts.list_drafts(engine, "u1")[0]["summary"] == "1 METAR · TAC and IWXXM · WIS2"
    saved = setup.save(engine, "u1", {"centre_id": "tt-ttms", "publish": {"products": ["taf"]}})
    assert setup.view(saved)["topics"] == ["origin/a/wis2/tt-ttms/data/recommended/weather/aviation/taf"]
    assert setup.load(engine, "u2")["updated_at"] is None


def test_http_routes_on_postgres(pg: tuple[Engine, Config]) -> None:
    engine, _cfg = pg
    app = FastAPI()
    for module in (prep, part2, wis2):
        app.include_router(module.router)
    app.dependency_overrides[prep_engine] = lambda: engine
    app.dependency_overrides[verify_supabase_token] = lambda: {"sub": "u-http"}
    api = TestClient(app)
    api.patch("/api/v1/dissemination/station-defaults/TTPP", json={"metar_ttaaii": "SATD31", "cccc": "TTPP"})
    heading = api.post(
        "/api/v1/dissemination/heading",
        json={"reports": [{"product": "METAR", "tac": "METAR TTPP 111800Z 09012KT 9999="}]},
    ).json()
    assert heading["heading_iwxxm"] == "LATD31 TTPP 111800"
    contact = api.post(
        "/api/v1/dissemination/contacts",
        json={"name": "RTH", "channel": "edis", "address": "edis@example.org", "products": ["ALL"]},
    ).json()
    made = api.post("/api/v1/dissemination/drafts", json={"channel": "edis", "contact_id": contact["id"]})
    assert made.status_code == 201
    assert api.get(f"/api/v1/dissemination/drafts/{made.json()['id']}").json()["contact_id"] == contact["id"]
    assert api.patch("/api/v1/wis2-setup", json={"centre_id": "tt-ttms"}).json()["centre_id"] == "tt-ttms"


def test_downgrade_drops_and_upgrade_restores(pg: tuple[Engine, Config]) -> None:
    engine, cfg = pg
    command.downgrade(cfg, "20261218_0041")
    assert _tables(engine) == set()
    command.upgrade(cfg, "head")
    assert _tables(engine) == TABLES
