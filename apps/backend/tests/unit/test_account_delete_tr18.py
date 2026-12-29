"""TR-18 / FR-098 signed-in account deletion.

Admin API calls are mocked with respx (no network). Row deletes run on an
in-memory SQLite stand-in for ``tac_work_sessions``.
"""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path
from typing import Any
from uuid import uuid4

import httpx
import pytest
import respx
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Column, MetaData, Table, Uuid, create_engine, func, insert, select
from sqlalchemy.engine import Engine
from sqlalchemy.exc import OperationalError
from sqlalchemy.pool import StaticPool
from src.routers import account
from src.services import account_deletion
from src.utilities.abuse_controls import install_abuse_controls
from src.utilities.security import verify_supabase_token

SUPABASE = "https://auth.example.test"
SECRET = "sb_secret_test_value"
USER = uuid4()


@pytest.fixture
def store(monkeypatch: pytest.MonkeyPatch) -> Iterator[tuple[Engine, Table]]:
    monkeypatch.setenv("SUPABASE_URL", SUPABASE)
    monkeypatch.setenv("SUPABASE_SECRET_KEY", SECRET)
    monkeypatch.setenv("DATABASE_URL", "sqlite+pysqlite:///:memory:")
    engine = create_engine(
        "sqlite+pysqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    metadata = MetaData()
    sessions = Table(
        "tac_work_sessions",
        metadata,
        Column("id", Uuid(), primary_key=True, default=uuid4),
        Column("user_id", Uuid(), nullable=False),
    )
    metadata.create_all(engine)
    account_deletion.reset_account_store_for_tests()
    monkeypatch.setattr(account_deletion, "_engine", engine)
    monkeypatch.setattr(account_deletion, "_sessions", sessions)
    account.limiter.reset()
    yield engine, sessions
    account.limiter.reset()


def _client(sub: str = str(USER), *, override: bool = True) -> TestClient:
    app = FastAPI()
    install_abuse_controls(app, limiter=account.limiter)
    app.include_router(account.router)
    if override:

        async def _claims() -> dict[str, Any]:
            return {"sub": sub}

        app.dependency_overrides[verify_supabase_token] = _claims
    return TestClient(app)


def _seed(engine: Engine, sessions: Table) -> None:
    with engine.begin() as conn:
        conn.execute(insert(sessions), [{"user_id": USER}, {"user_id": USER}, {"user_id": uuid4()}])


def _count(engine: Engine, table: Table, **where: object) -> int:
    stmt = select(func.count()).select_from(table)
    for key, value in where.items():
        stmt = stmt.where(table.c[key] == value)
    with engine.connect() as conn:
        return int(conn.execute(stmt).scalar_one())


def _admin_url(user: object = USER) -> str:
    return f"{SUPABASE}/auth/v1/admin/users/{user}"


@respx.mock
def test_delete_account_success(store: tuple[Engine, Table]) -> None:
    engine, sessions = store
    _seed(engine, sessions)
    route = respx.delete(_admin_url()).mock(return_value=httpx.Response(200, json={}))

    response = _client().delete("/api/v1/account")

    assert response.status_code == 200
    assert response.json() == {"deleted": True, "deleted_work_sessions": 2}
    sent = route.calls.last.request
    assert sent.headers["apikey"] == SECRET
    assert sent.headers["authorization"] == f"Bearer {SECRET}"
    assert _count(engine, sessions, user_id=USER) == 0
    assert _count(engine, sessions) == 1


@respx.mock
def test_admin_404_counts_as_deleted(store: tuple[Engine, Table]) -> None:
    respx.delete(_admin_url()).mock(return_value=httpx.Response(404))
    response = _client().delete("/api/v1/account")
    assert response.status_code == 200
    assert response.json() == {"deleted": True, "deleted_work_sessions": 0}


@respx.mock
@pytest.mark.parametrize(
    "admin",
    [httpx.Response(500), httpx.Response(403), httpx.ConnectError("down")],
)
def test_admin_failure_is_502_and_rolls_back(store: tuple[Engine, Table], admin: object) -> None:
    engine, sessions = store
    _seed(engine, sessions)
    if isinstance(admin, httpx.Response):
        respx.delete(_admin_url()).mock(return_value=admin)
    else:
        respx.delete(_admin_url()).mock(side_effect=admin)

    response = _client().delete("/api/v1/account")

    assert response.status_code == 502
    assert response.json() == {"detail": {"code": "auth_delete_failed"}}
    assert _count(engine, sessions, user_id=USER) == 2


def test_missing_token_is_401(store: tuple[Engine, Table]) -> None:
    response = _client(override=False).delete("/api/v1/account")
    assert response.status_code == 401


def test_non_uuid_subject_is_401(store: tuple[Engine, Table]) -> None:
    assert _client(sub="not-a-uuid").delete("/api/v1/account").status_code == 401


@pytest.mark.parametrize("missing", ["url", "secret"])
def test_missing_admin_config_is_503_before_deleting(
    store: tuple[Engine, Table], monkeypatch: pytest.MonkeyPatch, missing: str
) -> None:
    engine, sessions = store
    _seed(engine, sessions)
    if missing == "url":
        monkeypatch.setattr(account, "get_supabase_url", lambda: "")
    else:
        monkeypatch.delenv("SUPABASE_SECRET_KEY", raising=False)
        monkeypatch.delenv("SUPABASE_SERVICE_ROLE_KEY", raising=False)
    response = _client().delete("/api/v1/account")
    assert response.status_code == 503
    assert response.json() == {"detail": {"code": "account_deletion_unavailable"}}
    assert _count(engine, sessions, user_id=USER) == 2


def test_missing_database_is_503(store: tuple[Engine, Table], monkeypatch: pytest.MonkeyPatch) -> None:
    account_deletion.reset_account_store_for_tests()
    monkeypatch.delenv("DATABASE_URL", raising=False)
    response = _client().delete("/api/v1/account")
    assert response.status_code == 503
    assert response.json() == {"detail": {"code": "account_deletion_unavailable"}}


class _FailingCommit:
    """Engine stand-in whose transaction fails on commit."""

    def __init__(self) -> None:
        self.calls = 0

    def begin(self) -> _FailingCommit:
        return self

    def __enter__(self) -> _FailingCommit:
        return self

    def __exit__(self, *exc: object) -> None:
        raise OperationalError("commit", {}, Exception("lost connection"))

    def execute(self, *_args: object) -> object:
        self.calls += 1
        return type("R", (), {"rowcount": 1})()


def test_commit_failure_after_auth_delete_is_logged_and_503(
    store: tuple[Engine, Table],
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    fake = _FailingCommit()
    monkeypatch.setattr(account_deletion, "get_engine", lambda: fake)
    monkeypatch.setattr(account_deletion, "admin_delete_auth_user", lambda *_a, **_k: None)
    response = _client().delete("/api/v1/account")
    assert response.status_code == 503
    assert fake.calls == 1
    assert "deleted but row delete did not commit" in caplog.text
    assert SECRET not in caplog.text


def test_rate_limit_429(store: tuple[Engine, Table], monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(account_deletion, "admin_delete_auth_user", lambda *_a, **_k: None)
    client = _client()
    codes = [client.delete("/api/v1/account").status_code for _ in range(11)]
    assert codes[:10] == [200] * 10
    assert codes[10] == 429


def test_work_session_table_is_reflected_once(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    url = f"sqlite+pysqlite:///{tmp_path / 'account.db'}"
    metadata = MetaData()
    Table("tac_work_sessions", metadata, Column("id", Uuid(), primary_key=True), Column("user_id", Uuid()))
    metadata.create_all(create_engine(url))
    monkeypatch.setenv("DATABASE_URL", url)
    account_deletion.reset_account_store_for_tests()
    try:
        table = account_deletion.sessions_table()
        assert set(table.c.keys()) == {"id", "user_id"}
        assert account_deletion.sessions_table() is table
        assert account_deletion.get_engine() is account_deletion.get_engine()
    finally:
        account_deletion.reset_account_store_for_tests()


def test_client_id_query_is_not_part_of_the_contract() -> None:
    app = FastAPI()
    app.include_router(account.router)
    operation = app.openapi()["paths"]["/api/v1/account"]["delete"]
    assert [p["name"] for p in operation.get("parameters", [])] == []
