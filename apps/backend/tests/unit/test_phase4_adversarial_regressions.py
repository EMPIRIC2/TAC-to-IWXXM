"""Regression tests for the adversarial pass on the Beta page APIs (part 1: dissemination, WIS2, shared).

Each test name starts with the finding id it covers (M1..M8, L1..L14).
[Corpus: tests] [Corpus: api] [Corpus: dissemination-posture]
"""

from __future__ import annotations

import asyncio
import json
from collections.abc import Iterator
from typing import Any
from unittest.mock import MagicMock

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import Engine
from sqlalchemy.dialects.postgresql import Insert as PgInsert
from src.api_body_limit import BodyLimitMiddleware, is_limited
from src.api_validation_errors import install_validation_errors, request_validation_handler, safe_errors
from src.routers import dissemination_prep as prep
from src.routers import dissemination_prep_part2 as part2
from src.routers import wis2_setup as wis2
from src.schemas.text_rules import has_visible, line_text, normalize_icao, upper_ascii
from src.services.dissemination_prep_db import engine_for_url, lock_user, prep_engine, station_defaults, upsert
from src.services.dissemination_prep_heading import build_heading, check_heading, report_problem, report_time
from src.utilities.security import verify_supabase_token
from src.utilities.token_subject import token_subject

D = "/api/v1/dissemination"
METAR = "METAR TTPP 111800Z 09012KT 9999 FEW022 31/24 Q1013 NOSIG="
TAF = "TAF TTPP 111700Z 1118/1218 09012KT 9999 SCT020="
TOPIC = "origin/a/wis2/tt-cmo/data/recommended/weather/aviation/taf"
CONTACT = {"name": "RTH", "channel": "edis", "address": "edis@example.org", "products": ["ALL"]}


@pytest.fixture
def engine() -> Iterator[Engine]:
    eng = engine_for_url(None)
    yield eng
    eng.dispose()


def _app(engine: Engine, claims: dict[str, Any] | None = None) -> FastAPI:
    app = FastAPI()
    install_validation_errors(app)
    app.add_middleware(BodyLimitMiddleware)
    for module in (prep, part2, wis2):
        app.include_router(module.router)
    app.dependency_overrides[prep_engine] = lambda: engine
    app.dependency_overrides[verify_supabase_token] = lambda: claims or {"sub": "user-a"}
    return app


@pytest.fixture
def api(engine: Engine) -> TestClient:
    return TestClient(_app(engine), raise_server_exceptions=False)


def _post_raw(api: TestClient, path: str, raw: str) -> Any:
    return api.post(path, content=raw.encode("utf-8", "surrogatepass"), headers={"content-type": "application/json"})


# --- M1 / L10: validation errors never echo input and never 500 ---------------------------------


@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity", "1e999"])
def test_m1_nan_body_is_422(api: TestClient, literal: str) -> None:
    response = _post_raw(api, f"{D}/contacts", f'{{"name": {literal}, "channel": "edis"}}')
    assert response.status_code == 422
    for item in response.json()["detail"]:
        assert set(item) == {"loc", "msg", "type"}


def test_m1_deep_nesting_is_not_500(api: TestClient) -> None:
    deep = "[" * 1000 + "]" * 1000
    assert _post_raw(api, f"{D}/contacts", deep).status_code in {400, 422}
    assert _post_raw(api, f"{D}/contacts", f'{{"name": {deep}}}').status_code in {400, 422}


def test_m1_lone_surrogate_is_422(api: TestClient) -> None:
    for raw in ('{"name": "\\ud800", "channel": "edis"}', '{"\\ud800": 1}', '{"t1t2": "\\udfff"}'):
        path = f"{D}/heading/check" if "t1t2" in raw else f"{D}/contacts"
        response = _post_raw(api, path, raw)
        assert response.status_code == 422, raw
        assert "\\ud800" not in response.text


def test_m1_invalid_utf8_is_400(api: TestClient) -> None:
    response = api.post(f"{D}/contacts", content=b'{"name": "\xff"}', headers={"content-type": "application/json"})
    assert response.status_code in {400, 422}


def test_l10_rejected_secret_is_not_echoed(api: TestClient) -> None:
    response = api.patch("/api/v1/wis2-setup", json={"password": "hunter2-secret"})
    assert response.status_code == 422
    assert "hunter2-secret" not in response.text
    assert response.json()["detail"][0]["loc"] == ["body", "password"]


def test_m1_safe_errors_handles_odd_shapes() -> None:
    errors = safe_errors(["not a mapping", {"loc": "body", "msg": "x\udcff", "type": "t"}, {"loc": [True, 3]}])
    assert errors[0] == {"loc": [], "msg": "Invalid value.", "type": "value_error"}
    assert errors[1] == {"loc": [], "msg": "x?", "type": "t"}
    assert errors[2]["loc"] == ["True", 3]
    response = asyncio.run(request_validation_handler(MagicMock(), ValueError("plain")))
    assert response.status_code == 422
    assert json.loads(bytes(response.body)) == {"detail": []}


# --- M2: control characters and unsafe token subjects -----------------------------------------


@pytest.mark.parametrize("sub", ["a\x00b", "a\x01", "x" * 129, "\ud800", "a\u200bb", 7])
def test_m2_bad_token_sub_is_401(engine: Engine, sub: object) -> None:
    api = TestClient(_app(engine, {"sub": sub}))
    assert api.get(f"{D}/contacts").status_code == 401
    assert api.get("/api/v1/wis2-setup").status_code == 401


def test_m2_token_subject_helper() -> None:
    assert token_subject(None) is None
    assert token_subject({}) is None
    assert token_subject({"sub": ""}) is None
    assert token_subject({"sub": "x" * 128}) == "x" * 128
    with pytest.raises(HTTPException) as caught:
        token_subject({"sub": "nul\x00"})
    assert caught.value.status_code == 401


# --- M3 / M4: upserts and per-user locks -------------------------------------------------------


def test_m4_repeat_first_save_is_an_upsert(api: TestClient, engine: Engine) -> None:
    for _ in range(3):
        assert api.patch(f"{D}/station-defaults/TTPP", json={"cccc": "TTPP"}).status_code == 200
        assert api.patch("/api/v1/wis2-setup", json={"centre_name": "CMO"}).status_code == 200
    assert api.patch(f"{D}/station-defaults/TTPP", json={}).json()["cccc"] == "TTPP"
    assert api.get(f"{D}/station-defaults").json()["count"] == 1
    assert api.get("/api/v1/wis2-setup").json()["centre_name"] == "CMO"


def test_m3_lock_user_and_upsert_use_postgres_statements() -> None:
    conn = MagicMock()
    conn.dialect.name = "postgresql"
    lock_user(conn, "user-a")
    sql = str(conn.execute.call_args.args[0])
    assert "pg_advisory_xact_lock(hashtext(:user))" in sql
    assert conn.execute.call_args.args[1] == {"user": "user-a"}
    upsert(
        conn,
        station_defaults,
        keys=("user_id", "icao"),
        values={"user_id": "u", "icao": "TTPP"},
        changes={"cccc": "TTPP"},
    )
    assert isinstance(conn.execute.call_args.args[0], PgInsert)
    sqlite_conn = MagicMock()
    sqlite_conn.dialect.name = "sqlite"
    lock_user(sqlite_conn, "user-a")
    sqlite_conn.execute.assert_not_called()


# --- M5: body limit middleware ------------------------------------------------------------------


def test_m5_declared_length_over_64kb_is_413_on_delete(api: TestClient) -> None:
    response = api.request("DELETE", f"{D}/drafts/00000000-0000-0000-0000-000000000001", content=b"x" * (65 * 1024))
    assert response.status_code == 413


def _run(app: Any, scope: dict[str, Any], messages: list[dict[str, Any]]) -> list[dict[str, Any]]:
    sent: list[dict[str, Any]] = []
    queue = list(messages)

    async def receive() -> dict[str, Any]:
        return queue.pop(0) if queue else {"type": "http.disconnect"}

    async def send(message: dict[str, Any]) -> None:
        sent.append(message)

    asyncio.run(BodyLimitMiddleware(app, max_bytes=10)(scope, receive, send))
    return sent


def _scope(path: str, headers: list[tuple[bytes, bytes]] | None = None, kind: str = "http") -> dict[str, Any]:
    return {"type": kind, "path": path, "headers": headers or []}


def test_m5_streamed_body_stops_at_limit() -> None:
    called: list[bytes] = []

    async def app(_scope: Any, receive: Any, _send: Any) -> None:
        called.append((await receive())["body"])
        called.append(b"after:" + (await receive())["type"].encode())

    chunks = [{"type": "http.request", "body": b"123456", "more_body": True}] * 2
    sent = _run(app, _scope("/api/v1/wis2-setup"), chunks)
    assert sent[0]["status"] == 413
    assert called == []
    small = [{"type": "http.request", "body": b"12", "more_body": True}, {"type": "http.request", "body": b"34"}]
    assert _run(app, _scope("/api/v1/station-health/incidents/x"), small) == []
    assert called == [b"1234", b"after:http.disconnect"]


def test_m5_middleware_passes_other_traffic() -> None:
    seen: list[str] = []

    async def app(scope: Any, _receive: Any, _send: Any) -> None:
        seen.append(str(scope["path"]))

    _run(app, _scope("/api/v1/convert"), [])
    _run(app, _scope("/api/v1/dissemination", kind="websocket"), [])
    assert seen == ["/api/v1/convert", "/api/v1/dissemination"]
    assert _run(app, _scope("/api/v1/dissemination", [(b"content-length", b"11")]), [])[0]["status"] == 413
    assert _run(app, _scope("/api/v1/dissemination/x"), [{"type": "http.disconnect"}]) == []
    assert not is_limited("/api/v1/dissemination-other")
    assert is_limited("/api/v1/station-health/schedules/TTPP")


# --- M6 / L5: heading time ranges ---------------------------------------------------------------


def test_m6_invalid_report_time_goes_to_missing(api: TestClient) -> None:
    for tac in ("METAR TTPP 329960Z 09012KT=", "METAR TTPP 000000Z 09012KT="):
        body = api.post(f"{D}/heading", json={"reports": [{"product": "METAR", "tac": tac}]}).json()
        assert body["yygggg"] is None
        assert "yygggg" in body["missing"]
    assert report_time("METAR TTPP 312359Z") == "312359"


@pytest.mark.parametrize("value", ["329960", "000000", "312400", "311260"])
def test_l5_draft_heading_time_is_range_checked(api: TestClient, value: str) -> None:
    response = api.post(f"{D}/drafts", json={"heading": {"yygggg": value}})
    assert response.status_code == 422
    assert api.post(f"{D}/drafts", json={"heading": {"yygggg": "311259", "ii": "01"}}).status_code == 201
    assert api.post(f"{D}/drafts", json={"heading": {"ii": "00"}}).status_code == 422


# --- M7 / L1: ASCII-only codes ------------------------------------------------------------------


@pytest.mark.parametrize("icao", ["\uff54\uff54\uff50\uff50", "k\u0131ad", "\ufb00\ufb00", "TTP\u0661"])
def test_m7_non_ascii_icao_is_422(api: TestClient, icao: str) -> None:
    assert api.patch(f"{D}/station-defaults/{icao}", json={}).status_code == 422
    with pytest.raises(ValueError, match="ICAO"):
        normalize_icao(icao)


def test_l1_non_ascii_codes_are_rejected(api: TestClient) -> None:
    for body in ({"metar_ttaaii": "SATD3\u0661"}, {"metar_ttaaii": "sa\ufb0031"}, {"cccc": "k\u0131ad"}):
        assert api.patch(f"{D}/station-defaults/TTPP", json=body).status_code == 422
    for heading in (
        {"ii": "\u0660\u0661"},
        {"yygggg": "\u0661\u0661\u0661\u0668\u0660\u0660"},
        {"cccc": "\uff34\uff34\uff30\uff30"},
    ):
        assert api.post(f"{D}/drafts", json={"heading": heading}).status_code == 422
    checked = check_heading(
        {
            "t1t2": "\ufb00",
            "a1a2": "td",
            "ii": "\u0663\u0661",
            "cccc": "k\u0131ad",
            "yygggg": "\u0661\u0661\u0661\u0668\u0660\u0660",
        }
    )
    assert set(checked["errors"]) == {"t1t2", "ii", "cccc", "yygggg"}  # type: ignore[arg-type]
    assert checked["fields"]["a1a2"] == "TD"  # type: ignore[index]
    assert api.patch("/api/v1/wis2-setup", json={"centre_id": "tt-\u0441mo"}).status_code == 422
    assert api.patch("/api/v1/wis2-setup", json={"publish": {"stations": ["k\u0131ad"]}}).status_code == 422
    with pytest.raises(ValueError, match="ASCII"):
        upper_ascii("\ufb00")


class _Report:
    def __init__(self, product: str, tac: str) -> None:
        self.product = product
        self.tac = tac


def test_m7_ascii_upper_does_not_fold_ligatures(api: TestClient) -> None:
    built = build_heading([_Report("METAR", "METAR \ufb00PP 111800Z")], station=None, defaults=None)
    assert built["yygggg"] is None
    body = api.post(f"{D}/heading", json={"reports": [{"product": "METAR", "tac": "metar \ufb00pp 111800Z"}]}).json()
    assert body["station"] is None


# --- M8 / L13: contact links --------------------------------------------------------------------


@pytest.mark.parametrize(
    "address",
    [
        "https://user:pass@node.example.org/x",
        "https://user@node.example.org/x",
        "https://node.example.org/x?token=abc",
        "https://node.example.org/x?Access_Token=abc",
        "https://node.example.org/x?a=1&APIKEY=abc",
        "https://node.example.org/x#sig=abc",
        "https://node.example.org/x?Signature=1",
        "https://ex\u00e4mple.org/x",
        "https://xn--.example.org/x?password=",
    ],
)
def test_m8_l13_wis2_links_with_credentials_or_idn_are_422(api: TestClient, address: str) -> None:
    response = api.post(f"{D}/contacts", json={**CONTACT, "channel": "wis2", "address": address})
    assert response.status_code == 422
    assert address not in response.text


def test_m8_plain_wis2_link_is_accepted(api: TestClient) -> None:
    body = {**CONTACT, "channel": "wis2", "address": "https://xn--exmple-cua.org/x?topic=metar#top"}
    assert api.post(f"{D}/contacts", json=body).status_code == 201


@pytest.mark.parametrize("name", ["\u200b", "\u200b\u2060 \ufeff", "RTH\u202e", "A\u2066B"])
def test_l13_invisible_or_bidi_names_are_422(api: TestClient, name: str) -> None:
    assert api.post(f"{D}/contacts", json={**CONTACT, "name": name}).status_code == 422
    assert api.post(f"{D}/drafts", json={"title": name}).status_code == 422
    assert api.patch("/api/v1/wis2-setup", json={"centre_name": name}).status_code == 422
    assert api.patch("/api/v1/wis2-setup", json={"catalogue": {"title": name}}).status_code == 422


def test_l13_bidi_subject_is_422_and_text_rules(api: TestClient) -> None:
    assert api.post(f"{D}/drafts", json={"subject": "SATD31\u202e"}).status_code == 422
    assert api.post(f"{D}/drafts", json={"subject": "  SATD31 TTPP  "}).json()["subject"] == "SATD31 TTPP"
    assert line_text("", required=False) == ""
    assert has_visible("a\u200b")
    with pytest.raises(ValueError, match="visible"):
        line_text("", required=True)


# --- L2 / L3 / L4 -------------------------------------------------------------------------------


@pytest.mark.parametrize("body", [{"metar_ttaaii": "SATD00"}, {"taf_ttaaii": "FTTD00"}])
def test_l2_station_default_ii_00_is_422(api: TestClient, body: dict[str, str]) -> None:
    assert api.patch(f"{D}/station-defaults/TTPP", json=body).status_code == 422


def test_l3_deleting_a_contact_clears_it_from_drafts(api: TestClient, engine: Engine) -> None:
    contact = api.post(f"{D}/contacts", json=CONTACT).json()
    other = api.post(f"{D}/contacts", json={**CONTACT, "name": "Other"}).json()
    linked = api.post(f"{D}/drafts", json={"channel": "edis", "contact_id": contact["id"]}).json()
    kept = api.post(f"{D}/drafts", json={"channel": "edis", "contact_id": other["id"]}).json()
    foreign = TestClient(_app(engine, {"sub": "user-b"}))
    assert foreign.delete(f"{D}/contacts/{contact['id']}").status_code == 404
    assert api.get(f"{D}/drafts/{linked['id']}").json()["contact_id"] == contact["id"]
    assert api.delete(f"{D}/contacts/{contact['id']}").status_code == 204
    assert api.get(f"{D}/drafts/{linked['id']}").json()["contact_id"] is None
    assert api.get(f"{D}/drafts/{kept['id']}").json()["contact_id"] == other["id"]
    assert api.patch(f"{D}/drafts/{linked['id']}", json={"title": "Still saves"}).status_code == 200


@pytest.mark.parametrize(
    "topic",
    [
        "t",
        "…/data/recommended/weather/aviation/metar",
        "origin/a/wis2/tt-cmo/data/core/weather/aviation/metar",
        "origin/a/wis2/tt-cmo/data/recommended/weather/aviation/speci",
        "origin/a/wis2/TT/data/recommended/weather/aviation/taf",
    ],
)
def test_l4_draft_topic_must_be_a_built_topic(api: TestClient, topic: str) -> None:
    assert api.post(f"{D}/drafts", json={"topic": topic}).status_code == 422


def test_l4_built_topic_and_null_are_accepted(api: TestClient) -> None:
    assert api.post(f"{D}/drafts", json={"topic": TOPIC}).json()["topic"] == TOPIC
    assert api.post(f"{D}/drafts", json={"topic": None}).status_code == 201


# --- L14: product from the report text and TAF validity -----------------------------------------


def test_l14_product_disagreeing_with_text_is_422(api: TestClient) -> None:
    response = api.post(f"{D}/heading", json={"reports": [{"product": "METAR", "tac": TAF}]})
    assert response.status_code == 422
    assert response.json()["detail"] == "The report text is a TAF but the product is METAR."
    second = [{"product": "METAR", "tac": METAR}, {"product": "TAF", "tac": METAR}]
    assert api.post(f"{D}/heading", json={"reports": second}).status_code == 422
    assert api.post(f"{D}/heading", json={"reports": [{"product": "METAR", "tac": "TTPP 111800Z"}]}).status_code == 200


@pytest.mark.parametrize("validity", ["1899/1999", "1118/1225", "0018/0118", "3218/0118"])
def test_l14_taf_validity_out_of_range_is_422(api: TestClient, validity: str) -> None:
    tac = f"TAF TTPP 111700Z {validity} 09012KT 9999 SCT020="
    response = api.post(f"{D}/heading", json={"reports": [{"product": "TAF", "tac": tac}]})
    assert response.status_code == 422
    assert "validity" in response.json()["detail"]


def test_l14_report_problem_accepts_good_reports() -> None:
    assert report_problem("TAF", TAF) is None
    assert report_problem("TAF", "TAF TTPP 111700Z 1100/1124") is None
    assert report_problem("TAF", "TAF TTPP 111700Z NIL=") is None
    assert report_problem("SPECI", "speci TTPP 111820Z") is None
