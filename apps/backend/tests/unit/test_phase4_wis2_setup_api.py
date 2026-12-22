"""WIS2 setup tests (FR-097) [Corpus: tests] [Corpus: dissemination-posture §4, §5].

Defaults, partial saves, topics (only metar and taf leaves, always
``recommended``), steps, the core-policy warning, credential keys refused,
owner scoping and body size. ``connected`` and ``credentials_collected``
stay false.
"""

from __future__ import annotations

from collections.abc import Callable, Iterator

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Engine
from src.routers import wis2_setup as wis2
from src.services.dissemination_prep_db import engine_for_url, prep_engine
from src.services.wis2_setup_store import CENTRE_ID_WARNING, CORE_WARNING, topic_for
from src.utilities.security import verify_supabase_token

ClientFactory = Callable[[str], TestClient]
PATH = "/api/v1/wis2-setup"
CENTRE = {
    "centre_name": "Trinidad and Tobago Meteorological Service",
    "country": "Trinidad and Tobago",
    "centre_id": "tt-ttms",
    "contact_email": "ops@example.tt",
}


@pytest.fixture
def engine() -> Iterator[Engine]:
    eng = engine_for_url(None)
    yield eng
    eng.dispose()


@pytest.fixture
def client(engine: Engine) -> ClientFactory:
    def _make(sub: str = "user-a") -> TestClient:
        app = FastAPI()
        app.include_router(wis2.router)
        app.dependency_overrides[prep_engine] = lambda: engine
        app.dependency_overrides[verify_supabase_token] = lambda: {"sub": sub}
        return TestClient(app)

    return _make


def test_defaults_when_nothing_saved(client: ClientFactory) -> None:
    body = client("user-a").get(PATH).json()
    assert body["centre_id"] == ""
    assert body["publish"] == {"products": [], "format": "iwxxm_tac", "stations": "all"}
    assert body["catalogue"] == {"title": "", "data_policy": "recommended", "description": ""}
    assert body["topics"] == []
    assert body["topics_missing"] == []
    assert body["steps"] == {
        "centre": "todo",
        "connection": "not_connected",
        "publish": "todo",
        "catalogue": "optional",
    }
    assert body["connected"] is False
    assert body["credentials_collected"] is False
    assert body["warnings"] == []
    assert body["updated_at"] is None


def test_full_setup_builds_topics_and_steps(client: ClientFactory) -> None:
    api = client("user-a")
    body = {
        **CENTRE,
        "publish": {"products": ["metar_speci", "taf", "sigmet"], "format": "iwxxm", "stations": ["ttpp", "TTCP"]},
        "catalogue": {"title": "TT aviation", "description": "METAR, SPECI and TAF.\nIWXXM and TAC."},
    }
    saved = api.patch(PATH, json=body)
    assert saved.status_code == 200, saved.text
    view = saved.json()
    assert view["topics"] == [
        "origin/a/wis2/tt-ttms/data/recommended/weather/aviation/metar",
        "origin/a/wis2/tt-ttms/data/recommended/weather/aviation/taf",
    ]
    assert [m["product"] for m in view["topics_missing"]] == ["speci", "sigmet"]
    assert all(m["note"] for m in view["topics_missing"])
    assert view["publish"]["stations"] == ["TTPP", "TTCP"]
    assert view["catalogue"]["data_policy"] == "recommended"
    assert view["steps"] == {"centre": "done", "connection": "not_connected", "publish": "done", "catalogue": "done"}
    assert view["connected"] is False
    assert view["credentials_collected"] is False
    assert view["warnings"] == []
    assert view["updated_at"].endswith("Z")
    assert api.get(PATH).json() == view


def test_partial_patch_keeps_other_fields(client: ClientFactory) -> None:
    api = client("user-a")
    api.patch(PATH, json={**CENTRE, "publish": {"products": ["taf"]}})
    changed = api.patch(PATH, json={"country": "  Trinidad  "}).json()
    assert changed["country"] == "Trinidad"
    assert changed["centre_id"] == "tt-ttms"
    assert changed["publish"]["products"] == ["taf"]
    assert changed["topics"] == [topic_for("tt-ttms", "taf")]
    assert changed["topics_missing"] == []
    nulls = api.patch(PATH, json={"country": None, "contact_email": None}).json()
    assert nulls["country"] == "Trinidad"
    assert nulls["contact_email"] == "ops@example.tt"
    every = api.patch(PATH, json={"publish": {"products": ["taf"], "stations": "all"}}).json()
    assert every["publish"]["stations"] == "all"
    cleared = api.patch(PATH, json={"centre_id": "", "contact_email": ""}).json()
    assert cleared["topics"] == []
    assert cleared["warnings"] == [CENTRE_ID_WARNING]
    assert cleared["steps"]["centre"] == "todo"


def test_core_policy_is_saved_with_a_warning(client: ClientFactory) -> None:
    body = client("user-a").patch(PATH, json={"catalogue": {"data_policy": "core", "title": "x"}}).json()
    assert body["catalogue"]["data_policy"] == "core"
    assert body["warnings"] == [CORE_WARNING]
    assert body["steps"]["catalogue"] == "optional"
    assert body["topics"] == []


@pytest.mark.parametrize("key", ["username", "password", "token", "credentials"])
def test_credential_keys_are_refused(client: ClientFactory, key: str) -> None:
    api = client("user-a")
    assert api.patch(PATH, json={key: "secret"}).status_code == 422
    assert api.patch(PATH, json={"publish": {key: "secret"}}).status_code == 422
    assert api.patch(PATH, json={"catalogue": {key: "secret"}}).status_code == 422
    assert api.get(PATH).json()["credentials_collected"] is False


@pytest.mark.parametrize(
    "body",
    [
        {"centre_id": "TT-TTMS"},
        {"centre_id": "tt ttms"},
        {"centre_id": "../etc"},
        {"centre_id": "tt--ttms"},
        {"centre_id": "-tt"},
        {"centre_id": "tt-"},
        {"centre_id": "tt_ttms"},
        {"centre_id": "a" * 65},
        {"centre_name": "x" * 121},
        {"centre_name": "bad\x00name"},
        {"country": "x" * 81},
        {"contact_email": "not-an-email"},
        {"contact_email": "x" * 321},
        {"publish": {"products": ["speci"]}},
        {"publish": {"products": ["taf", "taf"]}},
        {"publish": {"format": "bufr"}},
        {"publish": {"stations": "some"}},
        {"publish": {"stations": ["TTP"]}},
        {"publish": {"stations": ["TTPP", "ttpp"]}},
        {"publish": {"stations": [f"T{i:03d}" for i in range(51)]}},
        {"catalogue": {"title": "x" * 161}},
        {"catalogue": {"title": "tab\there"}},
        {"catalogue": {"description": "x" * 2001}},
        {"catalogue": {"description": "bell\x07"}},
        {"catalogue": {"data_policy": "open"}},
        {"node_address": "https://wis2.example.org"},
    ],
)
def test_bad_input_is_422(client: ClientFactory, body: dict[str, object]) -> None:
    assert client("user-a").patch(PATH, json=body).status_code == 422


def test_fifty_stations_are_allowed(client: ClientFactory) -> None:
    stations = [f"T{i:03d}" for i in range(50)]
    body = client("user-a").patch(PATH, json={"publish": {"stations": stations}}).json()
    assert len(body["publish"]["stations"]) == 50


def test_setup_is_per_user(client: ClientFactory) -> None:
    client("user-a").patch(PATH, json=CENTRE)
    other = client("user-b")
    assert other.get(PATH).json()["centre_id"] == ""
    assert other.delete(PATH).status_code == 204
    assert client("user-a").get(PATH).json()["centre_id"] == "tt-ttms"


def test_delete_returns_to_defaults(client: ClientFactory) -> None:
    api = client("user-a")
    api.patch(PATH, json=CENTRE)
    assert api.delete(PATH).status_code == 204
    assert api.get(PATH).json()["updated_at"] is None
    assert api.delete(PATH).status_code == 204


def test_body_limit_is_16kb(client: ClientFactory) -> None:
    response = client("user-a").patch(PATH, json={"catalogue": {"description": "x" * (17 * 1024)}})
    assert response.status_code == 413
