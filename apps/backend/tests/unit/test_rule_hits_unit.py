"""GET /api/v1/rule-hits: per-user rule hit counts (Rule catalogs redesign).

[Corpus: api] [Corpus: tests] [Corpus: product §F7]
"""

from __future__ import annotations

from typing import Any
from unittest.mock import MagicMock, patch
from uuid import UUID

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import JSON, Column, MetaData, String, Table, Uuid, create_engine
from sqlalchemy.exc import OperationalError
from sqlalchemy.pool import StaticPool
from src.routers import rule_hits as rule_hits_module
from src.routers.rule_hits import count_rule_hits, session_codes
from src.utilities.security import verify_supabase_token

from auth.jwks import JwtVerificationError

USER = "11111111-1111-1111-1111-111111111111"
OTHER = "22222222-2222-2222-2222-222222222222"


def _app(claims: dict[str, Any] | None = None) -> TestClient:
    app = FastAPI()
    app.include_router(rule_hits_module.router)
    if claims is not None:
        app.dependency_overrides[verify_supabase_token] = lambda: claims
    return TestClient(app)


@pytest.fixture
def sqlite_sessions(monkeypatch: pytest.MonkeyPatch):
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    metadata = MetaData()
    table = Table(
        "tac_work_sessions",
        metadata,
        Column("id", String, primary_key=True),
        Column("user_id", Uuid),
        Column("issues", JSON),
        Column("deleted_at", String, nullable=True),
    )
    metadata.create_all(engine)
    monkeypatch.setattr(rule_hits_module.work_session_service, "_table", lambda: table)
    monkeypatch.setattr(rule_hits_module.work_session_service, "_get_engine", lambda: engine)
    return engine, table


def _insert(engine: Any, table: Table, rows: list[dict[str, Any]]) -> None:
    with engine.begin() as conn:
        for index, row in enumerate(rows):
            conn.execute(
                table.insert().values(
                    id=str(index),
                    user_id=UUID(row.get("user", USER)),
                    issues=row.get("issues"),
                    deleted_at=row.get("deleted_at"),
                )
            )


def test_session_codes_ignores_bad_items() -> None:
    issues = [
        {"source": "lint", "message": "m", "code": " AUTO_MISPLACED "},
        {"source": "lint", "message": "m", "code": "AUTO_MISPLACED"},
        {"source": "lint", "message": "no code"},
        {"source": "lint", "message": "m", "code": ""},
        {"source": "lint", "message": "m", "code": 7},
        "not-an-object",
    ]
    assert session_codes(issues) == {"AUTO_MISPLACED"}
    assert session_codes(None) == set()
    assert session_codes({"code": "X"}) == set()


def test_count_rule_hits_counts_once_per_session() -> None:
    result = count_rule_hits(
        [
            [{"code": "B"}, {"code": "A"}, {"code": "A"}],
            [{"code": "A"}],
            [],
        ]
    )
    assert result.hits == {"A": 2, "B": 1}
    assert list(result.hits) == ["A", "B"]
    assert result.sessions_scanned == 3


def test_rule_hits_reads_only_own_live_sessions(sqlite_sessions: Any) -> None:
    engine, table = sqlite_sessions
    _insert(
        engine,
        table,
        [
            {"issues": [{"source": "lint", "message": "m", "code": "AUTO_MISPLACED"}] * 2},
            {"issues": [{"source": "lint", "message": "m", "code": "AUTO_MISPLACED"}, {"code": "CAVOK_EXCLUDES_RVR"}]},
            {"issues": None},
            {"issues": [{"code": "AUTO_MISPLACED"}], "deleted_at": "2026-12-01"},
            {"issues": [{"code": "AUTO_MISPLACED"}], "user": OTHER},
        ],
    )
    response = _app({"sub": USER}).get("/api/v1/rule-hits")
    assert response.status_code == 200
    assert response.json() == {
        "hits": {"AUTO_MISPLACED": 2, "CAVOK_EXCLUDES_RVR": 1},
        "sessions_scanned": 3,
    }


def test_rule_hits_empty_history(sqlite_sessions: Any) -> None:
    response = _app({"sub": USER}).get("/api/v1/rule-hits")
    assert response.status_code == 200
    assert response.json() == {"hits": {}, "sessions_scanned": 0}


def test_adv_12_rule_hits_non_uuid_subject_is_401() -> None:
    for claims in ({"sub": "not-a-uuid"}, {}):
        response = _app(claims).get("/api/v1/rule-hits")
        assert response.status_code == 401
        assert response.json() == {"detail": {"code": "invalid_subject"}}


def test_rule_hits_db_error_503(monkeypatch: pytest.MonkeyPatch) -> None:
    broken = MagicMock(side_effect=OperationalError("select", {}, Exception("down")))
    monkeypatch.setattr(rule_hits_module.work_session_service, "_table", broken)
    response = _app({"sub": USER}).get("/api/v1/rule-hits")
    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "rule_hits_unavailable"


def test_rule_hits_missing_database_url_503(monkeypatch: pytest.MonkeyPatch) -> None:
    def _missing() -> None:
        raise HTTPException(status_code=503, detail="missing DATABASE_URL")

    monkeypatch.setattr(rule_hits_module.work_session_service, "_table", _missing)
    response = _app({"user_id": USER}).get("/api/v1/rule-hits")
    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "rule_hits_unavailable"


def test_rule_hits_without_token_401() -> None:
    response = _app().get("/api/v1/rule-hits")
    assert response.status_code == 401


def test_rule_hits_bad_token_401(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SUPABASE_JWKS_URL", "https://auth.example.invalid/jwks")
    with patch(
        "src.utilities.security.verify_access_token",
        side_effect=JwtVerificationError("bad token"),
    ):
        response = _app().get("/api/v1/rule-hits", headers={"Authorization": "Bearer nope"})
    assert response.status_code == 401
