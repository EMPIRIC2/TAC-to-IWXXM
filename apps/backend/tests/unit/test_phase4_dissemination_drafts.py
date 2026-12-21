"""Draft bulletin tests (FR-096) [Corpus: tests] [Corpus: dissemination-posture §1, §3].

CRUD, owner scoping, the EDIS TAC-only rule, contact ownership, limits and
body size.

Operations covered:

- DELETE, GET, PATCH ``/api/v1/dissemination/drafts/{draft_id}``
"""

from __future__ import annotations

from collections.abc import Callable, Iterator
from datetime import UTC, datetime, timedelta

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Engine
from src.routers import dissemination_prep as prep
from src.routers import dissemination_prep_part2 as part2
from src.services import dissemination_prep_drafts as drafts
from src.services.dissemination_prep_db import engine_for_url, prep_engine
from src.utilities.security import verify_supabase_token

ClientFactory = Callable[[str], TestClient]
METAR = "METAR TTPP 111800Z 09012KT 9999 FEW022 31/24 Q1013 NOSIG="
TAF = "TAF TTPP 111700Z 1118/1218 09012KT 9999 SCT020="
TOPIC = "origin/a/wis2/tt-cmo/data/recommended/weather/aviation/metar"
HEADING = {"t1t2": "SA", "a1a2": "TD", "ii": "31", "cccc": "TTPP", "yygggg": "111800", "bbb": None}
DRAFT: dict[str, object] = {
    "title": "Morning METAR",
    "reports": [{"product": "METAR", "tac": METAR}, {"product": "TAF", "tac": TAF}],
    "format": "tac",
    "heading": HEADING,
    "overrides": ["a1a2"],
    "channel": "edis",
    "contact_id": None,
    "topic": None,
    "subject": "SATD31 TTPP 111800",
}
EDIS_RULE = "EDIS takes TAC only. Send IWXXM over AMHS."


def _gone(*_args: object, **_kwargs: object) -> None:
    return None


@pytest.fixture
def engine() -> Iterator[Engine]:
    eng = engine_for_url(None)
    yield eng
    eng.dispose()


@pytest.fixture
def client(engine: Engine) -> ClientFactory:
    def _make(sub: str = "user-a") -> TestClient:
        app = FastAPI()
        app.include_router(prep.router)
        app.include_router(part2.router)
        app.dependency_overrides[prep_engine] = lambda: engine
        app.dependency_overrides[verify_supabase_token] = lambda: {"sub": sub}
        return TestClient(app)

    return _make


def _contact(api: TestClient) -> str:
    body = {"name": "RTH Washington", "channel": "edis", "address": "edis@example.org", "products": ["ALL"]}
    return str(api.post("/api/v1/dissemination/contacts", json=body).json()["id"])


def test_draft_round_trip(client: ClientFactory) -> None:
    api = client("user-a")
    contact_id = _contact(api)
    made = api.post("/api/v1/dissemination/drafts", json={**DRAFT, "contact_id": contact_id})
    assert made.status_code == 201, made.text
    draft = made.json()
    assert draft["title"] == "Morning METAR"
    assert draft["contact_id"] == contact_id
    assert draft["report_count"] == 2
    assert draft["heading_tac"] == "SATD31 TTPP 111800"
    assert draft["summary"] == "1 METAR, 1 TAF · TAC · EDIS"
    path = f"/api/v1/dissemination/drafts/{draft['id']}"
    assert api.get(path).json()["reports"][1]["product"] == "TAF"
    changed = api.patch(path, json={"title": "  Evening  ", "channel": "wis2", "format": "both", "topic": TOPIC})
    assert changed.status_code == 200, changed.text
    assert changed.json()["title"] == "Evening"
    assert changed.json()["summary"] == "1 METAR, 1 TAF · TAC and IWXXM · WIS2"
    assert changed.json()["subject"] == "SATD31 TTPP 111800"
    listing = api.get("/api/v1/dissemination/drafts").json()
    assert listing["count"] == 1
    assert "payload" not in listing["drafts"][0]
    assert "reports" not in listing["drafts"][0]
    assert api.delete(path).status_code == 204
    assert api.get(path).status_code == 404
    assert api.delete(path).status_code == 404
    assert api.patch(path, json={}).status_code == 404


def test_minimal_draft_uses_defaults(client: ClientFactory) -> None:
    draft = client("user-a").post("/api/v1/dissemination/drafts", json={}).json()
    assert draft["title"] == ""
    assert draft["channel"] == "wis2"
    assert draft["format"] == "tac"
    assert draft["report_count"] == 0
    assert draft["heading_tac"] is None
    assert draft["summary"] == "No reports · TAC · WIS2"


def test_heading_with_bbb_in_summary(client: ClientFactory) -> None:
    heading = {**HEADING, "bbb": "RRA"}
    draft = client("user-a").post("/api/v1/dissemination/drafts", json={**DRAFT, "heading": heading}).json()
    assert draft["heading_tac"] == "SATD31 TTPP 111800 RRA"


def test_list_is_newest_first(client: ClientFactory, monkeypatch: pytest.MonkeyPatch) -> None:
    api = client("user-a")
    start = datetime(2026, 12, 18, 18, 0, tzinfo=UTC)
    for minute, title in enumerate(("first", "second", "third")):
        monkeypatch.setattr(drafts, "utc_now", lambda m=minute: start + timedelta(minutes=m))
        api.post("/api/v1/dissemination/drafts", json={"title": title})
    titles = [row["title"] for row in api.get("/api/v1/dissemination/drafts").json()["drafts"]]
    assert titles == ["third", "second", "first"]


@pytest.mark.parametrize("fmt", ["iwxxm", "both"])
def test_edis_with_iwxxm_is_refused(client: ClientFactory, fmt: str) -> None:
    api = client("user-a")
    response = api.post("/api/v1/dissemination/drafts", json={**DRAFT, "format": fmt})
    assert response.status_code == 422
    assert response.json()["detail"] == EDIS_RULE
    draft = api.post("/api/v1/dissemination/drafts", json={**DRAFT, "channel": "wis2", "format": fmt}).json()
    switched = api.patch(f"/api/v1/dissemination/drafts/{draft['id']}", json={"channel": "edis"})
    assert switched.status_code == 422
    assert switched.json()["detail"] == EDIS_RULE


def test_contact_must_belong_to_caller(client: ClientFactory) -> None:
    other_contact = _contact(client("user-b"))
    api = client("user-a")
    response = api.post("/api/v1/dissemination/drafts", json={**DRAFT, "contact_id": other_contact})
    assert response.status_code == 422
    assert response.json()["detail"] == "Choose a contact from your address book."
    missing = "00000000-0000-0000-0000-000000000001"
    assert api.post("/api/v1/dissemination/drafts", json={**DRAFT, "contact_id": missing}).status_code == 422


def test_drafts_are_per_user(client: ClientFactory) -> None:
    draft = client("user-a").post("/api/v1/dissemination/drafts", json=DRAFT).json()
    path = f"/api/v1/dissemination/drafts/{draft['id']}"
    other = client("user-b")
    assert other.get("/api/v1/dissemination/drafts").json()["count"] == 0
    assert other.get(path).status_code == 404
    assert other.patch(path, json={"title": "x"}).status_code == 404
    assert other.delete(path).status_code == 404
    assert client("user-a").get(path).status_code == 200


def test_patch_rechecks_merged_draft(client: ClientFactory) -> None:
    api = client("user-a")
    draft = api.post("/api/v1/dissemination/drafts", json=DRAFT).json()
    path = f"/api/v1/dissemination/drafts/{draft['id']}"
    assert api.patch(path, json={"title": None}).status_code == 422
    assert api.patch(path, json={"credentials": "x"}).status_code == 422


def test_patch_lost_row_is_404(client: ClientFactory, monkeypatch: pytest.MonkeyPatch) -> None:
    api = client("user-a")
    draft = api.post("/api/v1/dissemination/drafts", json=DRAFT).json()
    monkeypatch.setattr(drafts, "update_draft", _gone)
    assert api.patch(f"/api/v1/dissemination/drafts/{draft['id']}", json={"title": "x"}).status_code == 404


@pytest.mark.parametrize(
    "changes",
    [
        {"title": "x" * 121},
        {"title": "bad\x1btitle"},
        {"reports": [{"product": "METAR", "tac": METAR}] * 21},
        {"reports": [{"product": "VAA", "tac": "x"}]},
        {"format": "xml"},
        {"channel": "amhs"},
        {"channel": "email"},
        {"heading": {"t1t2": "sa"}},
        {"heading": {"ii": "1"}},
        {"heading": {"cccc": "TTP1"}},
        {"heading": {"yygggg": "1118"}},
        {"heading": {"bbb": "RRZ"}},
        {"heading": {"nnnn": "NNNN"}},
        {"overrides": ["t1t2", "t1t2"]},
        {"overrides": ["nnnn"]},
        {"contact_id": "not-a-uuid"},
        {"topic": "x" * 201},
        {"topic": "line\nbreak"},
        {"subject": "x" * 201},
        {"send_now": True},
    ],
)
def test_draft_rejects_bad_input(client: ClientFactory, changes: dict[str, object]) -> None:
    response = client("user-a").post("/api/v1/dissemination/drafts", json={**DRAFT, **changes})
    assert response.status_code == 422


def test_draft_limit_is_409(client: ClientFactory, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(drafts, "MAX_DRAFTS", 1)
    api = client("user-a")
    assert api.post("/api/v1/dissemination/drafts", json={}).status_code == 201
    over = api.post("/api/v1/dissemination/drafts", json={})
    assert over.status_code == 409
    assert "up to 1 drafts" in over.json()["detail"]


def test_draft_body_limit_is_64kb(client: ClientFactory) -> None:
    reports = [{"product": "METAR", "tac": "x" * 4000}] * 17
    assert client("user-a").post("/api/v1/dissemination/drafts", json={"reports": reports}).status_code == 413
    within = [{"product": "METAR", "tac": "x" * 4000}] * 15
    assert client("user-a").post("/api/v1/dissemination/drafts", json={"reports": within}).status_code == 201


def test_edis_format_error_helper() -> None:
    assert drafts.edis_format_error({"channel": "edis", "format": "tac"}) is None
    assert drafts.edis_format_error({"channel": "wis2", "format": "iwxxm"}) is None
    assert drafts.edis_format_error({"channel": "edis", "format": "iwxxm"}) == EDIS_RULE
