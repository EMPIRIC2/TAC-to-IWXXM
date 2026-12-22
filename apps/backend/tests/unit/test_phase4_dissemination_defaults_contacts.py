"""Station defaults, address book, status and route guard tests (FR-096) [Corpus: tests].

Auth (401), owner scoping (404), validation (422), limits (409), body size
(413) and the absence of any send route [Corpus: dissemination-posture].

Operations covered:

- DELETE, PATCH ``/api/v1/dissemination/contacts/{contact_id}``
"""

from __future__ import annotations

from collections.abc import Callable, Iterator
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient
from sqlalchemy import Engine
from src.routers import dissemination_prep as prep
from src.routers import dissemination_prep_part2 as part2
from src.routers import wis2_setup as wis2
from src.services import dissemination_prep_store as store
from src.services.dissemination_prep_db import engine_for_url, prep_engine
from src.utilities.security import verify_supabase_token

ClientFactory = Callable[..., TestClient]


def _app(engine: Engine, claims: dict[str, Any] | None) -> FastAPI:
    app = FastAPI()
    for module in (prep, part2, wis2):
        app.include_router(module.router)
    app.dependency_overrides[prep_engine] = lambda: engine
    if claims is not None:
        app.dependency_overrides[verify_supabase_token] = lambda: claims
    return app


def _gone(*_args: object, **_kwargs: object) -> None:
    return None


@pytest.fixture
def engine() -> Iterator[Engine]:
    eng = engine_for_url(None)
    yield eng
    eng.dispose()


@pytest.fixture
def client(engine: Engine) -> ClientFactory:
    def _make(sub: str | None = "user-a", claims: dict[str, Any] | None = None) -> TestClient:
        chosen = claims if claims is not None else ({"sub": sub} if sub else None)
        return TestClient(_app(engine, chosen))

    return _make


CONTACT = {"name": "RTH Washington", "channel": "edis", "address": "edis@example.org", "products": ["METAR", "TAF"]}


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "/api/v1/dissemination/station-defaults"),
        ("PATCH", "/api/v1/dissemination/station-defaults/TTPP"),
        ("DELETE", "/api/v1/dissemination/station-defaults/TTPP"),
        ("GET", "/api/v1/dissemination/contacts"),
        ("POST", "/api/v1/dissemination/contacts"),
        ("PATCH", "/api/v1/dissemination/contacts/00000000-0000-0000-0000-000000000001"),
        ("DELETE", "/api/v1/dissemination/contacts/00000000-0000-0000-0000-000000000001"),
        ("POST", "/api/v1/dissemination/heading"),
        ("POST", "/api/v1/dissemination/heading/check"),
        ("GET", "/api/v1/dissemination/status"),
        ("GET", "/api/v1/dissemination/drafts"),
        ("POST", "/api/v1/dissemination/drafts"),
        ("GET", "/api/v1/dissemination/drafts/00000000-0000-0000-0000-000000000001"),
        ("PATCH", "/api/v1/dissemination/drafts/00000000-0000-0000-0000-000000000001"),
        ("DELETE", "/api/v1/dissemination/drafts/00000000-0000-0000-0000-000000000001"),
        ("GET", "/api/v1/wis2-setup"),
        ("PATCH", "/api/v1/wis2-setup"),
        ("DELETE", "/api/v1/wis2-setup"),
    ],
)
def test_every_route_needs_sign_in(client: ClientFactory, method: str, path: str) -> None:
    response = client(sub=None).request(method, path, json={})
    assert response.status_code == 401


def test_claims_without_sub_are_401(client: ClientFactory) -> None:
    response = client(claims={"email": "x@example.org"}).get("/api/v1/dissemination/status")
    assert response.status_code == 401


def test_no_route_sends_or_publishes() -> None:
    paths: list[tuple[str, set[str]]] = []
    for module in (prep, part2, wis2):
        for route in module.router.routes:
            assert isinstance(route, APIRoute)
            paths.append((route.path, set(route.methods or ())))
    for path, _methods in paths:
        for word in ("send", "publish", "transmit", "submit", "upload", "credential", "connect"):
            assert word not in path.lower()
    assert all("PUT" not in methods for _path, methods in paths)


def test_status_says_sending_is_not_connected(client: ClientFactory) -> None:
    body = client().get("/api/v1/dissemination/status").json()
    assert body["sending_connected"] is False
    assert body["sent_log"] == []
    assert [c["id"] for c in body["channels"]] == ["wis2", "edis"]
    assert body["channels"][0]["state"] == "not_connected"
    assert body["channels"][1]["state"] == "pending_registration"
    assert body["official_route_note"].startswith("AMHS is the official route for IWXXM.")


def test_station_defaults_round_trip(client: ClientFactory) -> None:
    api = client()
    assert api.get("/api/v1/dissemination/station-defaults").json() == {"stations": [], "count": 0}
    made = api.patch(
        "/api/v1/dissemination/station-defaults/ttpp",
        json={"metar_ttaaii": "satd31", "taf_ttaaii": "FTTD31", "cccc": "ttpp"},
    )
    assert made.status_code == 200
    assert made.json()["icao"] == "TTPP"
    assert made.json()["metar_ttaaii"] == "SATD31"
    assert made.json()["cccc"] == "TTPP"
    assert made.json()["updated_at"].endswith("Z")
    changed = api.patch("/api/v1/dissemination/station-defaults/TTPP", json={"taf_ttaaii": "FCTD31"})
    assert changed.json()["metar_ttaaii"] == "SATD31"
    assert changed.json()["taf_ttaaii"] == "FCTD31"
    cleared = api.patch("/api/v1/dissemination/station-defaults/TTPP", json={"cccc": None, "metar_ttaaii": None})
    assert cleared.json()["cccc"] is None
    assert cleared.json()["metar_ttaaii"] is None
    empty = api.patch("/api/v1/dissemination/station-defaults/TBPB", json={})
    assert empty.json() == {**empty.json(), "metar_ttaaii": None, "taf_ttaaii": None, "cccc": None}
    listing = api.get("/api/v1/dissemination/station-defaults").json()
    assert [row["icao"] for row in listing["stations"]] == ["TBPB", "TTPP"]
    assert listing["count"] == 2
    assert api.delete("/api/v1/dissemination/station-defaults/TTPP").status_code == 204
    assert api.delete("/api/v1/dissemination/station-defaults/TTPP").status_code == 404


@pytest.mark.parametrize(
    "body",
    [
        {"metar_ttaaii": "SATD3"},
        {"metar_ttaaii": "SA TD31"},
        {"metar_ttaaii": "FTTD31"},
        {"metar_ttaaii": "SATD3X"},
        {"taf_ttaaii": "SATD31"},
        {"taf_ttaaii": "FTTD311"},
        {"cccc": "TTP1"},
        {"cccc": "TTPPX"},
        {"unknown": "x"},
    ],
)
def test_station_default_rejects_bad_codes(client: ClientFactory, body: dict[str, object]) -> None:
    response = client().patch("/api/v1/dissemination/station-defaults/TTPP", json=body)
    assert response.status_code == 422


@pytest.mark.parametrize("icao", ["TTP", "1TPP", "TT-P", "TTPPPP"])
def test_station_default_rejects_bad_path_icao(client: ClientFactory, icao: str) -> None:
    api = client()
    assert api.patch(f"/api/v1/dissemination/station-defaults/{icao}", json={}).status_code == 422
    assert api.delete(f"/api/v1/dissemination/station-defaults/{icao}").status_code == 422


def test_station_defaults_are_per_user(client: ClientFactory) -> None:
    client("user-a").patch("/api/v1/dissemination/station-defaults/TTPP", json={"cccc": "TTPP"})
    other = client("user-b")
    assert other.get("/api/v1/dissemination/station-defaults").json()["count"] == 0
    assert other.delete("/api/v1/dissemination/station-defaults/TTPP").status_code == 404
    assert client("user-a").get("/api/v1/dissemination/station-defaults").json()["count"] == 1


def test_station_limit_is_409(client: ClientFactory, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(store, "MAX_STATIONS", 2)
    api = client()
    for icao in ("TTPP", "TBPB"):
        assert api.patch(f"/api/v1/dissemination/station-defaults/{icao}", json={}).status_code == 200
    over = api.patch("/api/v1/dissemination/station-defaults/TKPK", json={})
    assert over.status_code == 409
    assert "up to 2 stations" in over.json()["detail"]
    assert api.patch("/api/v1/dissemination/station-defaults/TTPP", json={"cccc": "TTPP"}).status_code == 200


def test_small_body_limit_by_header_is_413(client: ClientFactory) -> None:
    big = {"metar_ttaaii": "SATD31", "pad": "x" * (17 * 1024)}
    response = client().patch("/api/v1/dissemination/station-defaults/TTPP", json=big)
    assert response.status_code == 413
    assert "16 KB" in response.json()["detail"]


def test_small_body_limit_without_length_header_is_413(client: ClientFactory) -> None:
    payload = b'{"name": "' + b"x" * (17 * 1024) + b'"}'

    def chunks() -> Iterator[bytes]:
        yield payload

    response = client().post(
        "/api/v1/dissemination/contacts",
        content=chunks(),
        headers={"content-type": "application/json"},
    )
    assert response.status_code == 413


def test_contacts_round_trip(client: ClientFactory) -> None:
    api = client()
    made = api.post("/api/v1/dissemination/contacts", json={**CONTACT, "name": "  RTH Washington  "})
    assert made.status_code == 201
    contact = made.json()
    assert contact["name"] == "RTH Washington"
    assert contact["last_sent_at"] is None
    assert contact["products"] == ["METAR", "TAF"]
    second = {"name": "CMO WIS2 node", "channel": "wis2", "address": "https://wis2.example.org", "products": ["ALL"]}
    api.post("/api/v1/dissemination/contacts", json=second)
    listing = api.get("/api/v1/dissemination/contacts").json()
    assert [c["name"] for c in listing["contacts"]] == ["CMO WIS2 node", "RTH Washington"]
    assert listing["count"] == 2
    path = f"/api/v1/dissemination/contacts/{contact['id']}"
    renamed = api.patch(path, json={"name": "RTH Washington EDIS"})
    assert renamed.status_code == 200
    assert renamed.json()["name"] == "RTH Washington EDIS"
    assert renamed.json()["address"] == "edis@example.org"
    moved = api.patch(path, json={"channel": "amhs", "address": "C=US;A=ICAO;P=KWBC;O=KWBC;OU1=KWBCYMYX"})
    assert moved.json()["channel"] == "amhs"
    assert api.delete(path).status_code == 204
    assert api.delete(path).status_code == 404
    assert api.patch(path, json={"name": "x"}).status_code == 404


def test_contact_patch_rechecks_merged_contact(client: ClientFactory) -> None:
    api = client()
    contact = api.post("/api/v1/dissemination/contacts", json=CONTACT).json()
    path = f"/api/v1/dissemination/contacts/{contact['id']}"
    switched = api.patch(path, json={"channel": "wis2"})
    assert switched.status_code == 422
    assert api.patch(path, json={"name": None}).status_code == 422
    assert api.patch(path, json={"password": "x"}).status_code == 422


def test_contact_patch_lost_row_is_404(client: ClientFactory, monkeypatch: pytest.MonkeyPatch) -> None:
    api = client()
    contact = api.post("/api/v1/dissemination/contacts", json=CONTACT).json()
    monkeypatch.setattr(store, "update_contact", _gone)
    response = api.patch(f"/api/v1/dissemination/contacts/{contact['id']}", json={"name": "x"})
    assert response.status_code == 404


def test_contacts_are_per_user(client: ClientFactory) -> None:
    contact = client("user-a").post("/api/v1/dissemination/contacts", json=CONTACT).json()
    path = f"/api/v1/dissemination/contacts/{contact['id']}"
    other = client("user-b")
    assert other.get("/api/v1/dissemination/contacts").json()["count"] == 0
    assert other.patch(path, json={"name": "Mine now"}).status_code == 404
    assert other.delete(path).status_code == 404
    assert client("user-a").get("/api/v1/dissemination/contacts").json()["contacts"][0]["name"] == CONTACT["name"]


def test_contact_bad_id_is_422(client: ClientFactory) -> None:
    assert client().delete("/api/v1/dissemination/contacts/not-a-uuid").status_code == 422


@pytest.mark.parametrize(
    "changes",
    [
        {"name": ""},
        {"name": "   "},
        {"name": "Ops\x07desk"},
        {"name": "Ops\ndesk"},
        {"name": "x" * 81},
        {"channel": "fax"},
        {"address": ""},
        {"address": "x" * 321},
        {"address": "not-an-email"},
        {"address": "javascript:alert(1)"},
        {"address": "ops@example.org\x00"},
        {"products": []},
        {"products": ["METAR", "METAR"]},
        {"products": ["ALL", "TAF"]},
        {"products": ["VAA"]},
        {"products": ["METAR", "SPECI", "TAF", "SIGMET", "AIRMET", "ALL", "METAR"]},
        {"channel": "wis2", "address": "http://wis2.example.org"},
        {"channel": "wis2", "address": "ftp://wis2.example.org"},
        {"channel": "wis2", "address": "javascript:alert(1)"},
        {"channel": "wis2", "address": "https://"},
        {"channel": "wis2", "address": "https://wis2.example.org/a b"},
        {"channel": "email", "address": "ops@localhost"},
        {"channel": "amhs", "address": "C=US;O=KWBC\u00e9"},
        {"channel": "amhs", "address": "JavaScript:alert(1)"},
        {"extra": 1},
    ],
)
def test_contact_rejects_bad_input(client: ClientFactory, changes: dict[str, object]) -> None:
    response = client().post("/api/v1/dissemination/contacts", json={**CONTACT, **changes})
    assert response.status_code == 422


@pytest.mark.parametrize(
    ("channel", "address"),
    [
        ("email", "ops.desk+metar@met.example.tt"),
        ("edis", "EDIS@example.org"),
        ("wis2", "https://wis2.example.org:8443/data"),
        ("amhs", "C=TT;A=ICAO;P=TTPP;O=TTPP;OU1=TTPPYMYX"),
    ],
)
def test_contact_accepts_each_channel(client: ClientFactory, channel: str, address: str) -> None:
    response = client().post("/api/v1/dissemination/contacts", json={**CONTACT, "channel": channel, "address": address})
    assert response.status_code == 201
    assert response.json()["address"] == address


def test_contact_limit_is_409(client: ClientFactory, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(store, "MAX_CONTACTS", 1)
    api = client()
    assert api.post("/api/v1/dissemination/contacts", json=CONTACT).status_code == 201
    over = api.post("/api/v1/dissemination/contacts", json=CONTACT)
    assert over.status_code == 409
    assert client("user-b").post("/api/v1/dissemination/contacts", json=CONTACT).status_code == 201
