"""Regression tests for the adversarial pass on the privacy API (TR-17 / FR-100).

Each test is named after its finding: ``test_adv_<nn>_...``.
"""

from __future__ import annotations

import json
import threading
import time
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

import pytest
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from privacy_test_support import build_tables, install_sqlite_store
from pydantic import ValidationError
from sqlalchemy import MetaData, Table, create_engine, func, insert, select
from src.routers import privacy_analytics
from src.schemas.privacy import ClientIdRequest
from src.schemas.privacy_fields import APP_PAGES
from src.services import privacy_store
from src.services.privacy_scrub import scrub_text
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


def _event(**overrides: Any) -> dict[str, Any]:
    event: dict[str, Any] = {"name": "page_view", "page": "/", "occurred_at": datetime.now(UTC).isoformat()}
    event.update(overrides)
    return event


def _report(cid: UUID, **overrides: Any) -> dict[str, Any]:
    body: dict[str, Any] = {
        "client_id": str(cid),
        "kind": "TypeError",
        "message": "boom",
        "page": "/",
        "occurred_at": datetime.now(UTC).isoformat(),
    }
    body.update(overrides)
    return body


def _consented(client: TestClient) -> UUID:
    cid = uuid4()
    body = {"client_id": str(cid), "analytics": True, "error_reports": True, "source": "banner"}
    assert client.post(f"{BASE}/consent", json=body).status_code == 201
    return cid


def _stored_report(client: TestClient, cid: UUID, **overrides: Any) -> dict[str, Any]:
    assert client.post(f"{BASE}/error-reports", json=_report(cid, **overrides)).status_code == 202
    return client.post(f"{BASE}/export", json={"client_id": str(cid)}).json()["error_reports"][0]


# --- 1: page and browser allowlists ------------------------------------------


@pytest.mark.parametrize("page", ["/john-doe-example-org/kjfk-metar", "/convert", "/history/abc", "/HELP", "/help/"])
def test_adv_01_page_must_be_known_route(client: TestClient, page: str) -> None:
    cid = _consented(client)
    events = {"client_id": str(cid), "events": [_event(page=page)]}
    assert client.post(f"{BASE}/events", json=events).status_code == 422
    assert client.post(f"{BASE}/error-reports", json=_report(cid, page=page)).status_code == 422


def test_adv_01_every_known_route_is_accepted(client: TestClient) -> None:
    cid = _consented(client)
    events = {"client_id": str(cid), "events": [_event(page=page) for page in sorted(APP_PAGES)]}
    assert client.post(f"{BASE}/events", json=events).json() == {"accepted": len(APP_PAGES)}


@pytest.mark.parametrize("browser", ["Johnsmith 1234", "Chrome 12345", "chrome 1", "Chrome  1", "Opera 90", "Chrome\n"])
def test_adv_01_browser_must_be_known_family(client: TestClient, browser: str) -> None:
    cid = _consented(client)
    events = {"client_id": str(cid), "events": [_event(browser=browser)]}
    assert client.post(f"{BASE}/events", json=events).status_code == 422
    assert client.post(f"{BASE}/error-reports", json=_report(cid, browser=browser)).status_code == 422


def test_adv_01_known_browser_families_are_accepted(client: TestClient) -> None:
    cid = _consented(client)
    names = ["Chrome", "Edge 131", "Firefox 133", "Safari 18", "Other", "Other 1"]
    events = {"client_id": str(cid), "events": [_event(browser=name) for name in names]}
    assert client.post(f"{BASE}/events", json=events).json() == {"accepted": len(names)}


# --- 2: scrubbing and error kinds --------------------------------------------


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("ops(at)example.org", "[email]"),
        ("ops [at] example [dot] org", "[email]"),
        ("ops\uff20example.org", "[email]"),
        ("ops%40example.org", "[email]"),
        ("jos\u00e9@ex\u00e4mple.de", "[email]"),
        ("admin@localhost", "[email]"),
        ('"john doe"@example.org', "[email]"),
        ("ops at example dot org", "[email]"),
        ("metar kjfk 121151z 18010kt 10sm few250", "[report text removed]"),
        ("METAR,KJFK,121151Z,18010KT", "[report text removed]"),
        ("METAR\u200bKJFK\u200b121151Z\u200b18010KT", "[report text removed]"),
        ('["METAR KJFK 121151Z 18010KT"]', '["[report text removed]"]'),
        ('{"raw":"METAR KJFK 121151Z 18010KT=","x":1}', '{"raw":"[report text removed]","x":1}'),
        ("METAR KJFK\\n121151Z\\n18010KT", "[report text removed]"),
        (
            "METAR KJFK 121151Z 18010KT 10SM FEW250 22/12 A3002 RMK AO2 SLP165 T02220122= done",
            "[report text removed] done",
        ),
        ("failed KJFK 121151Z here", "failed [report text removed] here"),
        ("unknown station KJFK", "unknown station [station]"),
        ("airport: EGLL bad", "airport: [station] bad"),
        ("https://a.example/c#frag x", "https://a.example/c x"),
        ("https://user:pass@host.example/x", "https://host.example/x"),
        ("x.org?token=abc y", "x.org y"),
        ("foo?token=1 z", "foo z"),
        ("Authorization: Bearer abc.def.ghi", "Authorization: Bearer [token]"),
        ("got eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig here", "got [token] here"),
        ("password=hunter2 next", "password=[token] next"),
        ("/Users/johnsmith/app/x.js", "/Users/[user]/app/x.js"),
        ("/home/jane/x", "/home/[user]/x"),
        ("C:\\Users\\bob\\x.js", "C:\\Users\\[user]\\x.js"),
        ("C:\\\\Users\\\\bob\\\\x.js", "C:\\\\Users\\\\[user]\\\\x.js"),
        ("at parse (https://a.example/app.js?v=3:1:2)", "at parse (https://a.example/app.js:1:2)"),
        ("fn@https://a.example/app.js:1:2", "fn@https://a.example/app.js:1:2"),
        ("TypeError: x is undefined (reading 'y')", "TypeError: x is undefined (reading 'y')"),
    ],
)
def test_adv_02_scrub_misses(raw: str, expected: str) -> None:
    assert scrub_text(raw) == expected


def test_adv_02_scrub_keeps_stack_newlines() -> None:
    stack = "Error: METAR KJFK 121151Z\n\tat parse (/home/ann/app.js:1:2)"
    assert scrub_text(stack) == "Error: [report text removed]\n\tat parse (/home/[user]/app.js:1:2)"


@pytest.mark.parametrize(
    ("kind", "stored"),
    [
        ("TypeError", "TypeError"),
        ("ChunkLoadError", "ChunkLoadError"),
        ("john.doe@example.org", "Error"),
        ("KJFK", "Error"),
    ],
)
def test_adv_02_kind_is_allowlisted(client: TestClient, kind: str, stored: str) -> None:
    cid = _consented(client)
    assert _stored_report(client, cid, kind=kind)["kind"] == stored


# --- 5: streaming body caps --------------------------------------------------


async def test_adv_05_body_cap_stops_reading_chunked_body() -> None:
    route = next(r for r in privacy_analytics.router.routes if getattr(r, "path", "") == f"{BASE}/events")
    handler = route.get_route_handler()  # type: ignore[attr-defined]
    reads = 0

    async def receive() -> dict[str, Any]:
        nonlocal reads
        reads += 1
        return {"type": "http.request", "body": b"x" * 1024, "more_body": True}

    scope = {"type": "http", "method": "POST", "path": f"{BASE}/events", "headers": [], "query_string": b""}
    response = await handler(Request(scope, receive))
    assert response.status_code == 413
    assert reads == 33  # the 33rd 1 KB chunk passes the 32 KB cap; nothing more is read


def test_adv_05_chunked_body_under_cap_is_parsed(client: TestClient) -> None:
    body = json.dumps({"client_id": str(uuid4()), "analytics": True, "error_reports": False, "source": "banner"})
    response = client.post(
        f"{BASE}/consent",
        content=iter([body[:20].encode(), body[20:].encode()]),
        headers={"content-type": "application/json"},
    )
    assert response.status_code == 201
    assert response.json()["analytics"] is True


@pytest.mark.parametrize(("path", "cap"), [("consent", 4 * 1024), ("export", 1024), ("delete", 1024)])
def test_adv_05_new_routes_are_capped(client: TestClient, path: str, cap: int) -> None:
    big = json.dumps({"client_id": str(uuid4()), "pad": "x" * cap})
    response = client.post(f"{BASE}/{path}", content=iter([big.encode()]), headers={"content-type": "application/json"})
    assert response.status_code == 413
    assert response.json() == {"detail": {"code": "payload_too_large", "max_bytes": cap}}


def test_adv_05_every_post_route_has_a_cap() -> None:
    posts = [r.path for r in privacy_analytics.router.routes if "POST" in getattr(r, "methods", set())]
    assert posts
    assert all(path in privacy_analytics.BODY_CAPS for path in posts)


# --- 6: thread-safe reflection -----------------------------------------------


def test_adv_06_concurrent_first_table_use_reflects_once(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    url = f"sqlite+pysqlite:///{tmp_path / 'privacy.db'}"
    setup = create_engine(url)
    metadata = MetaData()
    build_tables(metadata)
    metadata.create_all(setup)
    setup.dispose()
    monkeypatch.setenv("DATABASE_URL", url)
    privacy_store.reset_privacy_store_for_tests()
    privacy_store.get_engine()
    built: list[str] = []

    def slow_table(name: str, *args: Any, **kwargs: Any) -> Table:
        built.append(name)
        time.sleep(0.2)
        return Table(name, *args, **kwargs)

    monkeypatch.setattr(privacy_store, "Table", slow_table)
    barrier = threading.Barrier(8)

    def first_use(_: int) -> Table:
        barrier.wait()
        return privacy_store.table(privacy_store.EVENTS_TABLE)

    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(first_use, range(8)))
    assert built == [privacy_store.EVENTS_TABLE]
    assert all(found is results[0] for found in results)
    privacy_store.reset_privacy_store_for_tests()


def test_adv_06_reflection_works_when_the_pool_is_exhausted(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    url = f"sqlite+pysqlite:///{tmp_path / 'privacy.db'}"
    setup = create_engine(url)
    metadata = MetaData()
    build_tables(metadata)
    metadata.create_all(setup)
    setup.dispose()
    monkeypatch.setenv("DATABASE_URL", url)
    privacy_store.reset_privacy_store_for_tests()
    tiny = create_engine(url, pool_size=1, max_overflow=0, pool_timeout=0.2)
    monkeypatch.setattr(privacy_store, "_engine", tiny)
    with tiny.connect():  # the only pooled connection is in use
        reflected = privacy_store.table(privacy_store.ERRORS_TABLE)
    assert "stack" in reflected.c
    privacy_store.reset_privacy_store_for_tests()


# --- 7: control, zero-width, and bidi characters -----------------------------


@pytest.mark.parametrize("kind", ["Type\x00Error", "TypeError\u200b", "\u202eTypeError", "Type\nError"])
def test_adv_07_hidden_characters_in_kind_are_422(client: TestClient, kind: str) -> None:
    cid = _consented(client)
    assert client.post(f"{BASE}/error-reports", json=_report(cid, kind=kind)).status_code == 422


@pytest.mark.parametrize("field", ["page", "browser"])
def test_adv_07_nul_in_event_field_is_422(client: TestClient, field: str) -> None:
    cid = _consented(client)
    events = {"client_id": str(cid), "events": [_event(**{field: "/\x00"})]}
    assert client.post(f"{BASE}/events", json=events).status_code == 422


def test_adv_07_message_and_stack_are_cleaned_not_refused(client: TestClient) -> None:
    cid = _consented(client)
    stored = _stored_report(
        client,
        cid,
        message="bad\x00 value\nnext\u202e line\ttab",
        stack="Error\r\n\tat a (x.js:1:2)\x00\u200b",
    )
    assert stored["message"] == "bad value next line tab"
    assert stored["stack"] == "Error\n\tat a (x.js:1:2)"


# --- 9: client_id must be a version 4 UUID -----------------------------------


@pytest.mark.parametrize(
    "client_id",
    [
        "00000000-0000-0000-0000-000000000000",
        "ffffffff-ffff-ffff-ffff-ffffffffffff",
        "a8098c1a-f86e-11da-bd1a-00112444be1e",
        "{6f1c2a4e-3b5d-4c7e-9f8a-1b2c3d4e5f60}",
        "urn:uuid:6f1c2a4e-3b5d-4c7e-9f8a-1b2c3d4e5f60",
        "6f1c2a4e3b5d4c7e9f8a1b2c3d4e5f60",
        "6f1c2a4e-3b5d-4c7e-cf8a-1b2c3d4e5f60",
        12345,
    ],
)
def test_adv_09_client_id_must_be_uuid4(client: TestClient, client_id: object) -> None:
    body = {"client_id": client_id, "analytics": True, "error_reports": True, "source": "banner"}
    assert client.post(f"{BASE}/consent", json=body).status_code == 422
    assert client.post(f"{BASE}/export", json={"client_id": client_id}).status_code == 422
    assert client.get(f"{BASE}/consent", params={"client_id": str(client_id)}).status_code == 422


def test_adv_09_uuid_objects_follow_the_same_rule() -> None:
    cid = uuid4()
    assert ClientIdRequest(client_id=cid).client_id == cid
    with pytest.raises(ValidationError):
        ClientIdRequest(client_id=UUID(int=0))


def test_adv_09_upper_case_uuid4_is_stored_lower_case(client: TestClient) -> None:
    raw = "6F1C2A4E-3B5D-4C7E-9F8A-1B2C3D4E5F60"
    body = {"client_id": raw, "analytics": True, "error_reports": True, "source": "banner"}
    assert client.post(f"{BASE}/consent", json=body).json()["client_id"] == raw.lower()


# --- 10: export and delete take a JSON body ----------------------------------


def test_adv_10_query_string_export_and_delete_are_gone(client: TestClient) -> None:
    cid = str(_consented(client))
    assert client.get(f"{BASE}/export", params={"client_id": cid}).status_code == 405
    assert client.delete(f"{BASE}/data", params={"client_id": cid}).status_code == 404
    assert client.post(f"{BASE}/export", json={"client_id": cid, "x": 1}).status_code == 422
    assert client.post(f"{BASE}/delete", json={"client_id": cid, "x": 1}).status_code == 422
    export = client.post(f"{BASE}/export", json={"client_id": cid}).json()
    assert set(export) == {"client_id", "exported_at", "consent_history", "usage_events", "error_reports", "truncated"}


# --- 11: consent order with tied timestamps ----------------------------------


def test_adv_11_consent_ties_are_ordered_by_seq(monkeypatch: pytest.MonkeyPatch) -> None:
    engine, tables = install_sqlite_store(monkeypatch)
    cid = uuid4()
    same = datetime(2026, 12, 18, 12, 0, tzinfo=UTC)
    with engine.begin() as conn:
        for analytics in (True, False, True, False):
            conn.execute(
                insert(tables["privacy_consent_records"]).values(
                    client_id=cid,
                    analytics=analytics,
                    error_reports=False,
                    source="banner",
                    policy_version="v",
                    recorded_at=same,
                )
            )
    latest = privacy_store.latest_consent(cid)
    assert latest is not None
    assert latest["analytics"] is False
    assert "seq" not in latest
    history = privacy_store.export_client_data(cid)["consent_history"]
    assert [row["analytics"] for row in history] == [False, True, False, True]
    assert all("seq" not in row for row in history)
    privacy_store.reset_privacy_store_for_tests()


# --- 12: delete for an unknown client writes nothing -------------------------


def test_adv_12_delete_unknown_client_writes_no_consent(client: TestClient) -> None:
    def consent_rows() -> int:
        tbl = privacy_store.table(privacy_store.CONSENT_TABLE)
        with privacy_store.get_engine().connect() as conn:
            return int(conn.execute(select(func.count()).select_from(tbl)).scalar_one())

    for _ in range(3):
        response = client.post(f"{BASE}/delete", json={"client_id": str(uuid4())})
        assert response.status_code == 200
        assert response.json() == {"deleted_usage_events": 0, "deleted_error_reports": 0, "consent": None}
    assert consent_rows() == 0
    known = _consented(client)
    deleted = client.post(f"{BASE}/delete", json={"client_id": str(known)}).json()
    assert deleted["consent"]["source"] == "delete"
    assert consent_rows() == 2
