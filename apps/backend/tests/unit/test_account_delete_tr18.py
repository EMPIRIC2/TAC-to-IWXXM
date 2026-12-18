"""TR-18 / FR-098 signed-in account deletion.

Admin API calls are mocked with respx (no network). Row deletes run on an
in-memory SQLite stand-in for ``tac_work_sessions`` and the privacy tables.
"""

from __future__ import annotations

from collections.abc import Iterator
from datetime import UTC, datetime
from typing import Any
from uuid import UUID, uuid4

import httpx
import pytest
import respx
from fastapi import FastAPI
from fastapi.testclient import TestClient
from privacy_test_support import install_sqlite_store
from sqlalchemy import Table, func, insert, select
from sqlalchemy.engine import Engine
from sqlalchemy.exc import OperationalError
from src.routers import account
from src.services import account_deletion, privacy_store
from src.utilities.abuse_controls import install_abuse_controls
from src.utilities.security import verify_supabase_token

SUPABASE = "https://auth.example.test"
SECRET = "sb_secret_test_value"
USER = uuid4()


@pytest.fixture
def store(monkeypatch: pytest.MonkeyPatch) -> Iterator[tuple[Engine, dict[str, Table]]]:
    monkeypatch.setenv("SUPABASE_URL", SUPABASE)
    monkeypatch.setenv("SUPABASE_SECRET_KEY", SECRET)
    engine, tables = install_sqlite_store(monkeypatch)
    account.limiter.reset()
    yield engine, tables
    account.limiter.reset()
    privacy_store.reset_privacy_store_for_tests()


def _client(sub: str = str(USER), *, override: bool = True) -> TestClient:
    app = FastAPI()
    install_abuse_controls(app, limiter=account.limiter)
    app.include_router(account.router)
    if override:

        async def _claims() -> dict[str, Any]:
            return {"sub": sub}

        app.dependency_overrides[verify_supabase_token] = _claims
    return TestClient(app)


def _seed(engine: Engine, tables: dict[str, Table], cid: UUID) -> None:
    with engine.begin() as conn:
        conn.execute(insert(tables["tac_work_sessions"]), [{"user_id": USER}, {"user_id": USER}, {"user_id": uuid4()}])
        conn.execute(
            insert(tables["usage_events"]).values(
                client_id=cid, name="page_view", page="/", occurred_at=datetime.now(UTC)
            )
        )
        conn.execute(
            insert(tables["privacy_consent_records"]).values(
                client_id=cid, analytics=True, error_reports=True, source="banner", policy_version="2026-12-18"
            )
        )


def _count(engine: Engine, table: Table, **where: object) -> int:
    stmt = select(func.count()).select_from(table)
    for key, value in where.items():
        stmt = stmt.where(table.c[key] == value)
    with engine.connect() as conn:
        return int(conn.execute(stmt).scalar_one())


def _admin_url(user: UUID = USER) -> str:
    return f"{SUPABASE}/auth/v1/admin/users/{user}"


@respx.mock
def test_delete_account_success_with_client_data(store: tuple[Engine, dict[str, Table]]) -> None:
    engine, tables = store
    cid = uuid4()
    _seed(engine, tables, cid)
    route = respx.delete(_admin_url()).mock(return_value=httpx.Response(200, json={}))

    response = _client().delete("/api/v1/account", params={"client_id": str(cid)})

    assert response.status_code == 200
    assert response.json() == {"deleted": True, "deleted_work_sessions": 2}
    sent = route.calls.last.request
    assert sent.headers["apikey"] == SECRET
    assert sent.headers["authorization"] == f"Bearer {SECRET}"
    assert _count(engine, tables["tac_work_sessions"], user_id=USER) == 0
    assert _count(engine, tables["tac_work_sessions"]) == 1
    assert _count(engine, tables["usage_events"], client_id=cid) == 0
    assert privacy_store.latest_consent(cid)["source"] == "delete"  # type: ignore[index]


@respx.mock
def test_admin_404_counts_as_deleted(store: tuple[Engine, dict[str, Table]]) -> None:
    respx.delete(_admin_url()).mock(return_value=httpx.Response(404))
    response = _client().delete("/api/v1/account")
    assert response.status_code == 200
    assert response.json() == {"deleted": True, "deleted_work_sessions": 0}


@respx.mock
@pytest.mark.parametrize(
    "admin",
    [httpx.Response(500), httpx.Response(403), httpx.ConnectError("down")],
)
def test_admin_failure_is_502_and_rolls_back(store: tuple[Engine, dict[str, Table]], admin: object) -> None:
    engine, tables = store
    cid = uuid4()
    _seed(engine, tables, cid)
    if isinstance(admin, httpx.Response):
        respx.delete(_admin_url()).mock(return_value=admin)
    else:
        respx.delete(_admin_url()).mock(side_effect=admin)

    response = _client().delete("/api/v1/account", params={"client_id": str(cid)})

    assert response.status_code == 502
    assert response.json() == {"detail": {"code": "auth_delete_failed"}}
    assert _count(engine, tables["tac_work_sessions"], user_id=USER) == 2
    assert _count(engine, tables["usage_events"], client_id=cid) == 1


def test_missing_token_is_401(store: tuple[Engine, dict[str, Table]]) -> None:
    response = _client(override=False).delete("/api/v1/account")
    assert response.status_code == 401


def test_non_uuid_subject_is_401(store: tuple[Engine, dict[str, Table]]) -> None:
    assert _client(sub="not-a-uuid").delete("/api/v1/account").status_code == 401


@pytest.mark.parametrize("missing", ["url", "secret"])
def test_missing_admin_config_is_503_before_deleting(
    store: tuple[Engine, dict[str, Table]], monkeypatch: pytest.MonkeyPatch, missing: str
) -> None:
    engine, tables = store
    _seed(engine, tables, uuid4())
    if missing == "url":
        monkeypatch.setattr(account, "get_supabase_url", lambda: "")
    else:
        monkeypatch.delenv("SUPABASE_SECRET_KEY", raising=False)
        monkeypatch.delenv("SUPABASE_SERVICE_ROLE_KEY", raising=False)
    response = _client().delete("/api/v1/account")
    assert response.status_code == 503
    assert response.json() == {"detail": {"code": "account_deletion_unavailable"}}
    assert _count(engine, tables["tac_work_sessions"], user_id=USER) == 2


def test_missing_database_is_503(store: tuple[Engine, dict[str, Table]], monkeypatch: pytest.MonkeyPatch) -> None:
    privacy_store.reset_privacy_store_for_tests()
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
    store: tuple[Engine, dict[str, Table]],
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    fake = _FailingCommit()
    monkeypatch.setattr(privacy_store, "get_engine", lambda: fake)
    monkeypatch.setattr(account_deletion, "admin_delete_auth_user", lambda *_a, **_k: None)
    response = _client().delete("/api/v1/account")
    assert response.status_code == 503
    assert fake.calls == 1
    assert "deleted but row delete did not commit" in caplog.text
    assert SECRET not in caplog.text


def test_rate_limit_429(store: tuple[Engine, dict[str, Table]], monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(account_deletion, "admin_delete_auth_user", lambda *_a, **_k: None)
    client = _client()
    codes = [client.delete("/api/v1/account").status_code for _ in range(11)]
    assert codes[:10] == [200] * 10
    assert codes[10] == 429
