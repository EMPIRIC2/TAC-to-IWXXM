"""Regression tests for the adversarial pass on the Beta page APIs (part 1: shared rules).

Each test name starts with the finding id it covers (M1..M8, L1..L14).
[Corpus: tests] [Corpus: api]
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
from sqlalchemy.dialects.postgresql import Insert as PgInsert
from src.api_body_limit import BodyLimitMiddleware, is_limited
from src.api_validation_errors import install_validation_errors, request_validation_handler, safe_errors
from src.routers import station_health_incidents, station_health_schedules
from src.schemas.text_rules import has_visible, line_text
from src.services import station_health_db
from src.services.station_health_db import lock_user, station_report_schedules, upsert
from src.utilities.security import verify_supabase_token
from src.utilities.token_subject import token_subject

INCIDENTS = "/api/v1/station-health/incidents"
SCHEDULES = "/api/v1/station-health/schedules"
INCIDENT = {"icao": "TTPP", "metric_id": "taf_timeliness", "title": "No TAF"}
SCHEDULE = {"metar_interval_minutes": 60, "operating": "F", "taf_type_hours": 24}


@pytest.fixture(autouse=True)
def _fresh_db(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    station_health_db.reset_engine()
    yield
    station_health_db.reset_engine()


def _app(claims: dict[str, Any] | None = None) -> FastAPI:
    app = FastAPI()
    install_validation_errors(app)
    app.add_middleware(BodyLimitMiddleware)
    app.include_router(station_health_incidents.router)
    app.include_router(station_health_schedules.router)
    app.dependency_overrides[verify_supabase_token] = lambda: claims or {"sub": "user-a"}
    return app


@pytest.fixture
def api() -> TestClient:
    return TestClient(_app(), raise_server_exceptions=False)


def _post_raw(api: TestClient, path: str, raw: str) -> Any:
    return api.post(path, content=raw.encode("utf-8", "surrogatepass"), headers={"content-type": "application/json"})


# --- M1 / L10: validation errors never echo input and never 500 ---------------------------------


@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity", "1e999"])
def test_m1_nan_body_is_422(api: TestClient, literal: str) -> None:
    response = _post_raw(api, INCIDENTS, f'{{"title": {literal}, "icao": "TTPP"}}')
    assert response.status_code == 422
    for item in response.json()["detail"]:
        assert set(item) == {"loc", "msg", "type"}


def test_m1_deep_nesting_is_not_500(api: TestClient) -> None:
    deep = "[" * 1000 + "]" * 1000
    assert _post_raw(api, INCIDENTS, deep).status_code in {400, 422}
    assert _post_raw(api, INCIDENTS, f'{{"title": {deep}}}').status_code in {400, 422}


def test_m1_lone_surrogate_is_422(api: TestClient) -> None:
    for raw in ('{"title": "\\ud800", "icao": "TTPP"}', '{"\\ud800": 1}'):
        response = _post_raw(api, INCIDENTS, raw)
        assert response.status_code == 422, raw
        assert "\\ud800" not in response.text


def test_m1_invalid_utf8_is_400(api: TestClient) -> None:
    response = api.post(INCIDENTS, content=b'{"title": "\xff"}', headers={"content-type": "application/json"})
    assert response.status_code in {400, 422}


def test_l10_rejected_secret_is_not_echoed(api: TestClient) -> None:
    response = api.post(INCIDENTS, json={**INCIDENT, "password": "hunter2-secret"})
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
def test_m2_bad_token_sub_is_401(sub: object) -> None:
    api = TestClient(_app({"sub": sub}))
    assert api.post(INCIDENTS, json=INCIDENT).status_code == 401
    assert api.patch(f"{SCHEDULES}/TTPP", json=SCHEDULE).status_code == 401


def test_m2_token_subject_helper() -> None:
    assert token_subject(None) is None
    assert token_subject({}) is None
    assert token_subject({"sub": ""}) is None
    assert token_subject({"sub": "x" * 128}) == "x" * 128
    with pytest.raises(HTTPException) as caught:
        token_subject({"sub": "nul\x00"})
    assert caught.value.status_code == 401


# --- M3: upserts and per-user locks -------------------------------------------------------


def test_m3_lock_user_and_upsert_use_postgres_statements() -> None:
    conn = MagicMock()
    conn.dialect.name = "postgresql"
    lock_user(conn, "user-a")
    sql = str(conn.execute.call_args.args[0])
    assert "pg_advisory_xact_lock(hashtext(:user))" in sql
    assert conn.execute.call_args.args[1] == {"user": "user-a"}
    upsert(
        conn,
        station_report_schedules,
        keys=("icao",),
        values={"icao": "TTPP", "operating": "F"},
        changes={"operating": "F"},
    )
    assert isinstance(conn.execute.call_args.args[0], PgInsert)
    sqlite_conn = MagicMock()
    sqlite_conn.dialect.name = "sqlite"
    lock_user(sqlite_conn, "user-a")
    sqlite_conn.execute.assert_not_called()


# --- M5: body limit middleware ------------------------------------------------------------------


def test_m5_declared_length_over_64kb_is_413_on_delete(api: TestClient) -> None:
    response = api.request("DELETE", f"{SCHEDULES}/TTPP", content=b"x" * (65 * 1024))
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
    sent = _run(app, _scope("/api/v1/station-health/incidents"), chunks)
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
    _run(app, _scope("/api/v1/station-health/incidents", kind="websocket"), [])
    assert seen == ["/api/v1/convert", "/api/v1/station-health/incidents"]
    assert _run(app, _scope("/api/v1/station-health/incidents", [(b"content-length", b"11")]), [])[0]["status"] == 413
    assert _run(app, _scope("/api/v1/station-health/incidents/x"), [{"type": "http.disconnect"}]) == []
    assert not is_limited("/api/v1/station-health/incidents-other")
    assert is_limited("/api/v1/station-health/schedules/TTPP")


# --- M7 / L1: ASCII-only codes ------------------------------------------------------------------


@pytest.mark.parametrize("icao", ["\uff54\uff54\uff50\uff50", "k\u0131ad", "\ufb00\ufb00", "TTP\u0661"])
def test_m7_non_ascii_icao_is_422(api: TestClient, icao: str) -> None:
    assert api.patch(f"{SCHEDULES}/{icao}", json=SCHEDULE).status_code == 422


# --- L13: text rules -----------------------------------------------------------------------


@pytest.mark.parametrize("name", ["\u200b", "\u200b\u2060 \ufeff", "RTH\u202e", "A\u2066B"])
def test_l13_invisible_or_bidi_titles_are_422(api: TestClient, name: str) -> None:
    assert api.post(INCIDENTS, json={**INCIDENT, "title": name}).status_code == 422


def test_l13_text_rules() -> None:
    assert line_text("", required=False) == ""
    assert line_text("  No TAF  ", required=True) == "No TAF"
    assert has_visible("a\u200b")
    with pytest.raises(ValueError, match="visible"):
        line_text("", required=True)
