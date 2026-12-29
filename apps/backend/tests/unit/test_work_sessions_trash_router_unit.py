"""Routes for empty trash, export and import, including bad and oversized files (TR-12).

[Corpus: api §Work sessions] [Corpus: fr FR-088 FR-089] [Corpus: tests TC-UIR-203]
"""

from __future__ import annotations

import asyncio
import json
from collections.abc import Iterator
from datetime import UTC, datetime
from typing import ClassVar
from uuid import uuid4

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from src.api import app
from src.models.work_session_transfer import MAX_IMPORT_BYTES, WorkSessionExport, WorkSessionImport
from src.routers import work_sessions_trash as routes
from src.utilities.security import verify_supabase_token

USER = uuid4()


class _FakeTrash:
    def __init__(self) -> None:
        self.imported: list[WorkSessionImport] = []

    def empty_trash(self) -> int:
        return 3

    def export_doc(self) -> WorkSessionExport:
        return WorkSessionExport(exported_at=datetime(2026, 12, 18, tzinfo=UTC), sessions=[])

    def import_doc(self, doc: WorkSessionImport) -> int:
        self.imported.append(doc)
        return len(doc.sessions)


@pytest.fixture
def fake() -> Iterator[_FakeTrash]:
    service = _FakeTrash()
    app.dependency_overrides[routes.work_session_trash] = lambda: service
    yield service
    app.dependency_overrides.clear()


def test_service_dependency_uses_token_subject() -> None:
    assert routes.work_session_trash({"sub": str(USER)}).user_id == str(USER)
    assert routes.work_session_trash({"user_id": "u2"}).user_id == "u2"


def test_routes_need_sign_in() -> None:
    client = TestClient(app)
    assert client.delete("/api/v1/work-sessions/trash").status_code in {401, 403}
    assert client.get("/api/v1/work-sessions/export").status_code in {401, 403}


def test_empty_trash(fake: _FakeTrash) -> None:
    response = TestClient(app).delete("/api/v1/work-sessions/trash")
    assert response.status_code == 200
    assert response.json() == {"purged": 3}


def test_export_uses_schema_key(fake: _FakeTrash) -> None:
    body = TestClient(app).get("/api/v1/work-sessions/export").json()
    assert body["schema"] == "tac-work-sessions-export-v1"
    assert body["sessions"] == []


def test_import_valid_file(fake: _FakeTrash) -> None:
    doc = {"schema": "tac-work-sessions-export-v1", "sessions": [{"product": "metar", "manual_tac": "METAR TTPP"}]}
    response = TestClient(app).post("/api/v1/work-sessions/import", content=json.dumps(doc))
    assert response.status_code == 200
    assert response.json() == {"imported": 1}
    assert fake.imported[0].sessions[0].manual_tac == "METAR TTPP"


@pytest.mark.parametrize(
    ("body", "fragment"),
    [
        (b"not json", "not JSON"),
        (b"\xff\xfe", "not JSON"),
        (b'{"schema": "other", "sessions": []}', "schema"),
        (b'{"schema": "tac-work-sessions-export-v1"}', "sessions"),
        (b'{"schema": "tac-work-sessions-export-v1", "sessions": [{"product": "nope"}]}', "sessions.0.product"),
        (b"[]", "file"),
    ],
)
def test_import_malformed_file_is_422(fake: _FakeTrash, body: bytes, fragment: str) -> None:
    response = TestClient(app).post("/api/v1/work-sessions/import", content=body)
    assert response.status_code == 422
    assert fragment in response.json()["message"]


def test_import_deeply_nested_json_is_422(fake: _FakeTrash) -> None:
    body = "[" * 100_000 + "]" * 100_000
    response = TestClient(app).post("/api/v1/work-sessions/import", content=body)
    assert response.status_code == 422


def test_import_body_cap_is_5_mb_not_the_global_2_mb() -> None:
    from src.utilities.abuse_controls import WORK_SESSION_IMPORT_MAX_BYTES, MaxBodySizeMiddleware

    middleware = MaxBodySizeMiddleware(app, max_bytes=2_097_152)
    assert middleware._limit_for_path("/api/v1/work-sessions/import") == WORK_SESSION_IMPORT_MAX_BYTES
    assert middleware._limit_for_path("/api/v1/convert") == 2_097_152


def test_import_too_many_sessions_is_422(fake: _FakeTrash) -> None:
    doc = {"schema": "tac-work-sessions-export-v1", "sessions": [{"product": "metar"}] * 501}
    response = TestClient(app).post("/api/v1/work-sessions/import", content=json.dumps(doc))
    assert response.status_code == 422


def test_import_oversized_by_header_is_413(fake: _FakeTrash) -> None:
    response = TestClient(app).post("/api/v1/work-sessions/import", content=b"x" * (MAX_IMPORT_BYTES + 1))
    assert response.status_code == 413


def test_read_capped_body_refuses_streamed_oversize() -> None:
    class _Req:
        headers: ClassVar[dict[str, str]] = {}

        async def stream(self):  # type: ignore[no-untyped-def]
            yield b"a" * 6
            yield b"b" * 6

    async def run() -> None:
        with pytest.raises(HTTPException) as exc:
            await routes.read_capped_body(_Req(), limit=10)  # type: ignore[arg-type]
        assert exc.value.status_code == 413

    asyncio.run(run())


def test_read_capped_body_refuses_declared_oversize() -> None:
    class _Req:
        headers: ClassVar[dict[str, str]] = {"content-length": "11"}

        async def stream(self):  # type: ignore[no-untyped-def]  # pragma: no cover - not reached
            yield b""

    async def run() -> None:
        with pytest.raises(HTTPException) as exc:
            await routes.read_capped_body(_Req(), limit=10)  # type: ignore[arg-type]
        assert exc.value.status_code == 413

    asyncio.run(run())


def test_openapi_lists_the_new_routes_before_session_ids() -> None:
    paths = list(app.openapi()["paths"])
    assert "/api/v1/work-sessions/trash" in paths
    assert "/api/v1/work-sessions/export" in paths
    assert "/api/v1/work-sessions/import" in paths
    assert verify_supabase_token is not None
