"""TR-17 / FR-100 privacy consent, usage events, error reports, export, delete.

Covers success, validation failures, consent gate, body caps, scrubbing,
store-unavailable paths, retention purge, and rate limits.

Operations covered:

- GET, POST ``/api/v1/privacy/consent``
- POST ``/api/v1/privacy/delete``
- POST ``/api/v1/privacy/error-reports``
- POST ``/api/v1/privacy/events``
- POST ``/api/v1/privacy/export``
"""

from __future__ import annotations

import json
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

import pytest
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from privacy_test_support import build_tables, install_sqlite_store
from sqlalchemy import MetaData, create_engine, insert, select
from sqlalchemy.exc import OperationalError
from src.routers import privacy_analytics
from src.services import privacy_store
from src.services.privacy_scrub import EMAIL_MARK, TAC_MARK, scrub_optional, scrub_text
from src.utilities.abuse_controls import install_abuse_controls

BASE = "/api/v1/privacy"


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    install_sqlite_store(monkeypatch)
    privacy_analytics.limiter.reset()
    app = FastAPI()
    install_abuse_controls(app, limiter=privacy_analytics.limiter)
    app.include_router(privacy_analytics.router)
    yield TestClient(app)
    privacy_analytics.limiter.reset()
    privacy_store.reset_privacy_store_for_tests()


def _iso(delta: timedelta = timedelta()) -> str:
    return (datetime.now(UTC) + delta).isoformat()


def _event(**overrides: Any) -> dict[str, Any]:
    event: dict[str, Any] = {"name": "page_view", "page": "/", "occurred_at": _iso()}
    event.update(overrides)
    return event


def _consent(client: TestClient, cid: UUID, *, analytics: bool, errors: bool) -> dict[str, Any]:
    response = client.post(
        f"{BASE}/consent",
        json={"client_id": str(cid), "analytics": analytics, "error_reports": errors, "source": "banner"},
    )
    assert response.status_code == 201
    return response.json()


def _report(cid: UUID, **overrides: Any) -> dict[str, Any]:
    body: dict[str, Any] = {
        "client_id": str(cid),
        "kind": "TypeError",
        "message": "boom",
        "page": "/",
        "occurred_at": _iso(),
    }
    body.update(overrides)
    return body


# --- scrubbing ---------------------------------------------------------------


def test_scrub_removes_email_tac_and_query() -> None:
    text = (
        "user ops.lead@example.org failed on METAR TTPP 021200Z 09010KT 9999 FEW020 "
        "at https://app.example.com/convert?report=METAR+TTPP&email=a@b.co ok"
    )
    out = scrub_text(text)
    assert "example.org" not in out
    assert EMAIL_MARK in out
    assert TAC_MARK in out
    assert "TTPP" not in out
    assert "?" not in out
    assert "https://app.example.com/convert" in out


def test_scrub_keeps_short_upper_runs_and_stack_frames() -> None:
    assert scrub_text("HTTP 500") == "HTTP 500"
    frame = "at convert (/assets/app.js:12:5)"
    assert scrub_text(frame) == frame
    assert scrub_text("/help?x=1") == "/help"
    assert scrub_text("TAF\nKJFK 121130Z\n1212/1318") == TAC_MARK
    assert scrub_optional(None) is None
    assert scrub_optional("a@b.io") == EMAIL_MARK


# --- consent -----------------------------------------------------------------


def test_consent_round_trip_and_policy_version(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    cid = uuid4()
    missing = client.get(f"{BASE}/consent", params={"client_id": str(cid)})
    assert missing.status_code == 404
    assert missing.json() == {"detail": {"code": "consent_not_found"}}

    first = _consent(client, cid, analytics=True, errors=False)
    assert first["client_id"] == str(cid)
    assert first["analytics"] is True
    assert first["error_reports"] is False
    assert first["source"] == "banner"
    assert first["dnt"] is False
    assert first["policy_version"] == "2026-12-18"
    assert first["recorded_at"].endswith("Z")

    monkeypatch.setenv("PRIVACY_POLICY_VERSION", "2027-01-01")
    second = client.post(
        f"{BASE}/consent",
        json={
            "client_id": str(cid),
            "analytics": False,
            "error_reports": True,
            "source": "privacy_page",
            "dnt": True,
        },
    ).json()
    assert second["policy_version"] == "2027-01-01"
    current = client.get(f"{BASE}/consent", params={"client_id": str(cid)}).json()
    assert current["analytics"] is False
    assert current["source"] == "privacy_page"
    assert current["dnt"] is True


@pytest.mark.parametrize(
    "body",
    [
        {"client_id": "not-a-uuid", "analytics": True, "error_reports": True, "source": "banner"},
        {"client_id": str(uuid4()), "analytics": True, "error_reports": True, "source": "delete"},
        {"client_id": str(uuid4()), "analytics": "yes", "error_reports": True, "source": "banner"},
        {"client_id": str(uuid4()), "analytics": True, "error_reports": True, "source": "banner", "email": "a@b.c"},
        {"client_id": str(uuid4()), "analytics": True, "source": "banner"},
    ],
)
def test_consent_validation_failures(client: TestClient, body: dict[str, Any]) -> None:
    assert client.post(f"{BASE}/consent", json=body).status_code == 422


def test_query_client_id_must_be_uuid(client: TestClient) -> None:
    assert client.get(f"{BASE}/consent", params={"client_id": "abc"}).status_code == 422
    assert client.get(f"{BASE}/consent").status_code == 422


@pytest.mark.parametrize("path", ["export", "delete"])
def test_body_client_id_must_be_uuid(client: TestClient, path: str) -> None:
    assert client.post(f"{BASE}/{path}", json={"client_id": "abc"}).status_code == 422
    assert client.post(f"{BASE}/{path}", json={}).status_code == 422


# --- usage events ------------------------------------------------------------


def test_events_require_analytics_consent(client: TestClient) -> None:
    cid = uuid4()
    body = {"client_id": str(cid), "events": [_event()]}
    refused = client.post(f"{BASE}/events", json=body)
    assert refused.status_code == 403
    assert refused.json() == {"detail": {"code": "analytics_consent_required"}}

    _consent(client, cid, analytics=False, errors=True)
    assert client.post(f"{BASE}/events", json=body).status_code == 403

    _consent(client, cid, analytics=True, errors=False)
    full = _event(
        name="convert_finished",
        product="TAF",
        duration_ms=420,
        viewport_w=1440,
        viewport_h=900,
        browser="Firefox 133",
    )
    ok = client.post(f"{BASE}/events", json={"client_id": str(cid), "events": [_event(), full]})
    assert ok.status_code == 202
    assert ok.json() == {"accepted": 2}

    # Withdraw: later events are refused.
    _consent(client, cid, analytics=False, errors=False)
    assert client.post(f"{BASE}/events", json=body).status_code == 403


@pytest.mark.parametrize(
    "event",
    [
        _event(name="free_text"),
        _event(name="Page_View"),
        _event(text="METAR TTPP 021200Z"),
        _event(station="TTPP"),
        _event(page="/convert?report=METAR"),
        _event(page="/history/ABC"),
        _event(page="convert"),
        _event(product="GAMET"),
        _event(duration_ms=-1),
        _event(duration_ms=3_600_001),
        _event(duration_ms="5"),
        _event(viewport_w=10_001),
        _event(viewport_h=-1),
        _event(browser="Firefox 133.0.1"),
        _event(browser="ops@example.org"),
        _event(occurred_at=_iso(-timedelta(days=8))),
        # Built at collection time, so well past the clock allowance even in a slow run.
        _event(occurred_at=_iso(timedelta(days=1))),
        _event(occurred_at=datetime.now(UTC).replace(tzinfo=None).isoformat()),
    ],
)
def test_event_validation_failures(client: TestClient, event: dict[str, Any]) -> None:
    cid = uuid4()
    _consent(client, cid, analytics=True, errors=True)
    response = client.post(f"{BASE}/events", json={"client_id": str(cid), "events": [event]})
    assert response.status_code == 422


def test_event_batch_size_and_envelope(client: TestClient) -> None:
    cid = uuid4()
    _consent(client, cid, analytics=True, errors=True)
    assert client.post(f"{BASE}/events", json={"client_id": str(cid), "events": []}).status_code == 422
    many = {"client_id": str(cid), "events": [_event() for _ in range(51)]}
    assert client.post(f"{BASE}/events", json=many).status_code == 422
    extra = {"client_id": str(cid), "events": [_event()], "note": "free text"}
    assert client.post(f"{BASE}/events", json=extra).status_code == 422
    fifty = {"client_id": str(cid), "events": [_event() for _ in range(50)]}
    assert client.post(f"{BASE}/events", json=fifty).json() == {"accepted": 50}


def test_events_body_over_32kb_is_413_before_parsing(client: TestClient) -> None:
    big = json.dumps({"client_id": str(uuid4()), "events": [_event(page="/" + "a" * 40000)]})
    response = client.post(f"{BASE}/events", content=big, headers={"content-type": "application/json"})
    assert response.status_code == 413
    assert response.json() == {"detail": {"code": "payload_too_large", "max_bytes": 32 * 1024}}


async def test_body_cap_checks_read_size_without_content_length() -> None:
    route = next(r for r in privacy_analytics.router.routes if getattr(r, "path", "") == f"{BASE}/events")
    handler = route.get_route_handler()  # type: ignore[attr-defined]
    payload = b"x" * (32 * 1024 + 1)

    async def receive() -> dict[str, Any]:
        return {"type": "http.request", "body": payload, "more_body": False}

    scope = {
        "type": "http",
        "method": "POST",
        "path": f"{BASE}/events",
        "headers": [(b"content-length", b"oops")],
        "query_string": b"",
    }
    response = await handler(Request(scope, receive))
    assert response.status_code == 413


# --- error reports -----------------------------------------------------------


def test_error_reports_gate_scrub_and_export(client: TestClient) -> None:
    cid = uuid4()
    refused = client.post(f"{BASE}/error-reports", json=_report(cid))
    assert refused.status_code == 403
    assert refused.json() == {"detail": {"code": "error_reports_consent_required"}}

    _consent(client, cid, analytics=True, errors=False)
    assert client.post(f"{BASE}/error-reports", json=_report(cid)).status_code == 403

    _consent(client, cid, analytics=True, errors=True)
    body = _report(
        cid,
        message="Parse failed for METAR TTPP 021200Z 09010KT sent by ops@example.org",
        stack="Error\n at parse (https://app.example.com/assets/app.js?v=3:1:2)",
        browser="Chrome 131",
    )
    accepted = client.post(f"{BASE}/error-reports", json=body)
    assert accepted.status_code == 202
    assert accepted.json() == {"accepted": 1}
    client.post(f"{BASE}/events", json={"client_id": str(cid), "events": [_event()]})

    export = client.post(f"{BASE}/export", json={"client_id": str(cid)})
    assert export.status_code == 200
    data = export.json()
    assert data["client_id"] == str(cid)
    assert data["truncated"] is False
    assert data["exported_at"].endswith("Z")
    assert len(data["consent_history"]) == 2
    assert data["consent_history"][0]["error_reports"] is True
    assert len(data["usage_events"]) == 1
    stored = data["error_reports"][0]
    assert stored["message"] == f"Parse failed for {TAC_MARK} sent by {EMAIL_MARK}"
    assert "?v=3" not in stored["stack"]
    assert "client_id" not in stored
    assert "id" not in stored


@pytest.mark.parametrize(
    "overrides",
    [
        {"kind": ""},
        {"kind": "x" * 65},
        {"message": ""},
        {"message": "x" * 501},
        {"stack": "x" * 4001},
        {"page": "/x?y=1"},
        {"occurred_at": _iso(-timedelta(days=30))},
        {"client_id": "nope"},
        {"extra": "free text"},
    ],
)
def test_error_report_validation_failures(client: TestClient, overrides: dict[str, Any]) -> None:
    cid = uuid4()
    _consent(client, cid, analytics=True, errors=True)
    assert client.post(f"{BASE}/error-reports", json=_report(cid, **overrides)).status_code == 422


def test_error_report_body_over_16kb_is_413(client: TestClient) -> None:
    big = json.dumps(_report(uuid4(), stack="x" * 17000))
    response = client.post(f"{BASE}/error-reports", content=big, headers={"content-type": "application/json"})
    assert response.status_code == 413


# --- export / delete ---------------------------------------------------------


def test_delete_then_export_is_empty(client: TestClient) -> None:
    cid = uuid4()
    other = uuid4()
    _consent(client, cid, analytics=True, errors=True)
    _consent(client, other, analytics=True, errors=True)
    client.post(f"{BASE}/events", json={"client_id": str(cid), "events": [_event(), _event()]})
    client.post(f"{BASE}/events", json={"client_id": str(other), "events": [_event()]})
    client.post(f"{BASE}/error-reports", json=_report(cid))

    deleted = client.post(f"{BASE}/delete", json={"client_id": str(cid)})
    assert deleted.status_code == 200
    body = deleted.json()
    assert body["deleted_usage_events"] == 2
    assert body["deleted_error_reports"] == 1
    assert body["consent"]["source"] == "delete"
    assert body["consent"]["analytics"] is False
    assert body["consent"]["error_reports"] is False

    data = client.post(f"{BASE}/export", json={"client_id": str(cid)}).json()
    assert data["usage_events"] == []
    assert data["error_reports"] == []
    assert data["consent_history"][0]["source"] == "delete"
    assert client.post(f"{BASE}/events", json={"client_id": str(cid), "events": [_event()]}).status_code == 403
    # Other clients keep their data.
    assert len(client.post(f"{BASE}/export", json={"client_id": str(other)}).json()["usage_events"]) == 1


def test_export_truncates_at_cap(client: TestClient) -> None:
    cid = uuid4()
    _consent(client, cid, analytics=True, errors=True)
    client.post(f"{BASE}/events", json={"client_id": str(cid), "events": [_event(), _event()]})
    data = privacy_store.export_client_data(cid, cap=1)
    assert data["truncated"] is True
    assert len(data["usage_events"]) == 1


# --- store unavailable / DB errors -------------------------------------------


def test_503_without_database_url(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    privacy_store.reset_privacy_store_for_tests()
    monkeypatch.delenv("DATABASE_URL", raising=False)
    cid = str(uuid4())
    unavailable = {"detail": {"code": "privacy_store_unavailable"}}
    calls = [
        client.post(
            f"{BASE}/consent", json={"client_id": cid, "analytics": True, "error_reports": True, "source": "banner"}
        ),
        client.get(f"{BASE}/consent", params={"client_id": cid}),
        client.post(f"{BASE}/events", json={"client_id": cid, "events": [_event()]}),
        client.post(f"{BASE}/error-reports", json=_report(UUID(cid))),
        client.post(f"{BASE}/export", json={"client_id": cid}),
        client.post(f"{BASE}/delete", json={"client_id": cid}),
    ]
    for response in calls:
        assert response.status_code == 503
        assert response.json() == unavailable


def _db_down(*_args: object, **_kwargs: object) -> None:
    raise OperationalError("select", {}, Exception("connection refused"))


def test_503_on_database_errors(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    cid = uuid4()
    _consent(client, cid, analytics=True, errors=True)
    monkeypatch.setattr(privacy_store, "insert_usage_events", _db_down)
    monkeypatch.setattr(privacy_store, "insert_error_report", _db_down)
    events = client.post(f"{BASE}/events", json={"client_id": str(cid), "events": [_event()]})
    assert events.status_code == 503
    assert client.post(f"{BASE}/error-reports", json=_report(cid)).status_code == 503
    monkeypatch.setattr(privacy_store, "latest_consent", _db_down)
    assert client.post(f"{BASE}/events", json={"client_id": str(cid), "events": [_event()]}).status_code == 503


# --- rate limits -------------------------------------------------------------


def test_rate_limits_return_429(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("RATE_LIMIT_PRIVACY_PER_MIN", "2")
    monkeypatch.setenv("RATE_LIMIT_PRIVACY_EVENTS_PER_MIN", "1")
    monkeypatch.setenv("RATE_LIMIT_PRIVACY_ERRORS_PER_MIN", "1")
    cid = str(uuid4())
    for _ in range(2):
        assert client.post(f"{BASE}/export", json={"client_id": cid}).status_code == 200
    assert client.post(f"{BASE}/export", json={"client_id": cid}).status_code == 429
    events = {"client_id": cid, "events": [_event()]}
    assert client.post(f"{BASE}/events", json=events).status_code == 403
    assert client.post(f"{BASE}/events", json=events).status_code == 429
    report = _report(UUID(cid))
    assert client.post(f"{BASE}/error-reports", json=report).status_code == 403
    assert client.post(f"{BASE}/error-reports", json=report).status_code == 429


# --- store internals and retention -------------------------------------------


def test_env_helpers(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("PRIVACY_RETENTION_DAYS", raising=False)
    assert privacy_store.retention_days() is None
    for bad in ("abc", "0", "-3"):
        monkeypatch.setenv("PRIVACY_RETENTION_DAYS", bad)
        assert privacy_store.retention_days() is None
    monkeypatch.setenv("PRIVACY_RETENTION_DAYS", "30")
    assert privacy_store.retention_days() == 30
    monkeypatch.setenv("PRIVACY_POLICY_VERSION", "  ")
    assert privacy_store.policy_version() == privacy_store.DEFAULT_POLICY_VERSION
    assert privacy_analytics._declared_length(Request({"type": "http", "headers": []})) == -1


def test_engine_and_reflection_from_database_url(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    url = f"sqlite+pysqlite:///{tmp_path / 'privacy.db'}"
    setup = create_engine(url)
    build_tables_metadata = MetaData()
    build_tables(build_tables_metadata)
    build_tables_metadata.create_all(setup)
    setup.dispose()

    monkeypatch.delenv("DATABASE_URL", raising=False)
    privacy_store.reset_privacy_store_for_tests()
    with pytest.raises(privacy_store.PrivacyStoreUnavailableError):
        privacy_store.get_engine()

    monkeypatch.setenv("DATABASE_URL", url)
    engine = privacy_store.get_engine()
    assert privacy_store.get_engine() is engine
    reflected = privacy_store.table(privacy_store.EVENTS_TABLE)
    assert privacy_store.table(privacy_store.EVENTS_TABLE) is reflected
    assert "occurred_at" in reflected.c
    privacy_store.reset_privacy_store_for_tests()
    assert privacy_store._engine is None


def test_purge_expired(monkeypatch: pytest.MonkeyPatch) -> None:
    engine, tables = install_sqlite_store(monkeypatch)
    now = datetime.now(UTC)
    cid = uuid4()
    with engine.begin() as conn:
        for age in (1, 40):
            when = now - timedelta(days=age)
            conn.execute(
                insert(tables["usage_events"]).values(client_id=cid, name="page_view", page="/", occurred_at=when)
            )
            conn.execute(
                insert(tables["error_reports"]).values(client_id=cid, kind="E", message="m", page="/", occurred_at=when)
            )
    assert privacy_store.purge_expired(now, None) == {"usage_events": 0, "error_reports": 0}
    assert privacy_store.purge_expired(now, 30) == {"usage_events": 1, "error_reports": 1}
    with engine.connect() as conn:
        assert len(conn.execute(select(tables["usage_events"])).all()) == 1
    privacy_store.reset_privacy_store_for_tests()


def test_json_value_handles_naive_and_plain_values() -> None:
    naive = datetime(2026, 12, 18, 12, 0, 0)  # SQLite returns naive values
    assert privacy_store._json_value(naive) == "2026-12-18T12:00:00Z"
    assert privacy_store._json_value(5) == 5
    uid = uuid4()
    assert privacy_store._json_value(uid) == str(uid)
