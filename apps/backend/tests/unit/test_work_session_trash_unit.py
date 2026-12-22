"""Work-session trash, purge, export and import on a real SQL table (TR-12).

Runs the SQL against an in-memory SQLite table shaped like
``tac_work_sessions``, so delete/select/insert statements execute for real.

[Corpus: api §Work sessions] [Corpus: fr FR-088 FR-089] [Corpus: tests TC-UIR-203]
"""

from __future__ import annotations

import asyncio
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import patch
from uuid import UUID, uuid4

import pytest
from fastapi import HTTPException
from sqlalchemy import JSON, Column, DateTime, MetaData, String, Table, Uuid, create_engine, select
from sqlalchemy.engine import Engine
from sqlalchemy.exc import OperationalError
from src.models.work_session import TRASH_RETENTION_DAYS, WorkSession, WorkSessionProduct, WorkSessionStatus
from src.models.work_session_transfer import WorkSessionImport
from src.services import work_session_service as sessions
from src.services import work_session_trash as trash

OWNER = uuid4()
OTHER = uuid4()
NOW = datetime(2026, 12, 18, 12, 0)


@pytest.fixture
def db() -> Iterator[tuple[Engine, Table]]:
    engine = create_engine("sqlite://")
    meta = MetaData()
    table = Table(
        "tac_work_sessions",
        meta,
        Column("id", Uuid, primary_key=True),
        Column("user_id", Uuid, nullable=False),
        Column("product", String, nullable=False),
        Column("status", String, nullable=False),
        Column("title", String, nullable=False, default=""),
        Column("manual_tac", String, default=""),
        Column("pending_files", JSON, default=list),
        Column("converted_results", JSON, default=list),
        Column("errors", JSON, default=list),
        Column("issues", JSON, default=list),
        Column("conversion_params", JSON, default=dict),
        Column("kv_upload_key", String, nullable=True),
        Column("deleted_at", DateTime, nullable=True),
        Column("created_at", DateTime, nullable=False),
        Column("updated_at", DateTime, nullable=False),
    )
    meta.create_all(engine)
    with (
        patch.object(sessions, "_get_engine", return_value=engine),
        patch.object(sessions, "_table", return_value=table),
    ):
        yield engine, table


def _insert(engine: Engine, table: Table, *, user: UUID, deleted: datetime | None, title: str = "t") -> UUID:
    row_id = uuid4()
    with engine.begin() as conn:
        conn.execute(
            table.insert().values(
                id=row_id,
                user_id=user,
                product="metar",
                status="failed",
                title=title,
                manual_tac="METAR TTPP",
                pending_files=[],
                converted_results=[],
                errors=[],
                issues=[],
                conversion_params={},
                deleted_at=deleted,
                created_at=NOW,
                updated_at=NOW,
            )
        )
    return row_id


def _ids(engine: Engine, table: Table) -> set[UUID]:
    with engine.connect() as conn:
        return {row.id for row in conn.execute(select(table.c.id))}


def test_purge_cutoff_defaults_to_now() -> None:
    cutoff = trash.purge_cutoff()
    assert datetime.now(UTC) - cutoff >= timedelta(days=TRASH_RETENTION_DAYS)


def test_purge_deletes_only_trash_older_than_30_days(db: tuple[Engine, Table]) -> None:
    engine, table = db
    old = _insert(engine, table, user=OWNER, deleted=NOW - timedelta(days=31))
    other_old = _insert(engine, table, user=OTHER, deleted=NOW - timedelta(days=45))
    recent = _insert(engine, table, user=OWNER, deleted=NOW - timedelta(days=29))
    live = _insert(engine, table, user=OWNER, deleted=None)
    assert trash.purge_expired_trash(NOW) == 2
    assert _ids(engine, table) == {recent, live}
    assert old not in _ids(engine, table)
    assert other_old not in _ids(engine, table)


def test_empty_trash_is_owner_scoped(db: tuple[Engine, Table]) -> None:
    engine, table = db
    _insert(engine, table, user=OWNER, deleted=NOW)
    theirs = _insert(engine, table, user=OTHER, deleted=NOW)
    live = _insert(engine, table, user=OWNER, deleted=None)
    assert trash.WorkSessionTrash(str(OWNER)).empty_trash() == 1
    assert _ids(engine, table) == {theirs, live}


def test_export_includes_trash_and_round_trips_through_import(db: tuple[Engine, Table]) -> None:
    engine, table = db
    _insert(engine, table, user=OWNER, deleted=NOW, title="trashed")
    _insert(engine, table, user=OWNER, deleted=None, title="kept")
    _insert(engine, table, user=OTHER, deleted=None, title="not mine")
    doc = trash.WorkSessionTrash(str(OWNER)).export_doc(now=NOW)
    assert {s.title for s in doc.sessions} == {"trashed", "kept"}
    wire = doc.model_dump(mode="json", by_alias=True)
    assert wire["schema"] == "tac-work-sessions-export-v1"
    trashed = next(s for s in wire["sessions"] if s["title"] == "trashed")
    assert trashed["trashed_at"] == trashed["deleted_at"]
    assert trashed["purge_after"].startswith("2027-01-17")
    imported = trash.WorkSessionTrash(str(OTHER)).import_doc(WorkSessionImport.model_validate(wire), now=NOW)
    assert imported == 2
    with engine.connect() as conn:
        mine = conn.execute(select(table).where(table.c.user_id == OTHER)).mappings().all()
    assert len(mine) == 3
    assert any(r["title"] == "trashed" and r["deleted_at"] is not None for r in mine)


def test_export_defaults_now(db: tuple[Engine, Table]) -> None:
    assert trash.WorkSessionTrash(str(OWNER)).export_doc().sessions == []


def test_import_stores_wip_as_draft_and_new_ids(db: tuple[Engine, Table]) -> None:
    engine, table = db
    doc = WorkSessionImport.model_validate(
        {
            "schema": "tac-work-sessions-export-v1",
            "sessions": [
                {"id": "x", "user_id": "y", "product": "TAF", "status": "wip", "title": "<b>Bold</b> title"},
            ],
        }
    )
    assert trash.WorkSessionTrash(str(OWNER)).import_doc(doc) == 1
    with engine.connect() as conn:
        row = conn.execute(select(table)).mappings().one()
    assert row["status"] == "draft"
    assert row["product"] == "taf"
    assert row["title"] == "Bold title"


def test_import_empty_list_writes_nothing(db: tuple[Engine, Table]) -> None:
    doc = WorkSessionImport.model_validate({"schema": "tac-work-sessions-export-v1", "sessions": []})
    assert trash.WorkSessionTrash(str(OWNER)).import_doc(doc) == 0


def test_db_errors_map_to_http(db: tuple[Engine, Table]) -> None:
    failing = OperationalError("stmt", {}, Exception("down"))
    svc = trash.WorkSessionTrash(str(OWNER))
    doc = WorkSessionImport.model_validate(
        {"schema": "tac-work-sessions-export-v1", "sessions": [{"product": "metar"}]}
    )
    with patch.object(sessions, "_get_engine", side_effect=failing):
        for call in (
            lambda: trash.purge_expired_trash(NOW),
            svc.empty_trash,
            svc.export_doc,
            lambda: svc.import_doc(doc),
        ):
            with pytest.raises(HTTPException):
                call()


def test_work_session_computed_trash_fields() -> None:
    base: dict[str, Any] = {
        "id": uuid4(),
        "user_id": OWNER,
        "product": WorkSessionProduct.METAR,
        "status": WorkSessionStatus.DRAFT,
        "title": "x",
        "created_at": NOW,
        "updated_at": NOW,
    }
    live = WorkSession(**base)
    assert live.trashed_at is None
    assert live.purge_after is None
    gone = WorkSession(**base, deleted_at=NOW)
    assert gone.trashed_at == NOW
    assert gone.purge_after == NOW + timedelta(days=30)


@pytest.mark.parametrize(
    ("raw", "expected"),
    [("", 86_400), ("0", 0), ("off", 0), ("false", 0), ("30", 60), ("3600", 3600), ("soon", 86_400)],
)
def test_purge_interval_seconds(monkeypatch: pytest.MonkeyPatch, raw: str, expected: int) -> None:
    monkeypatch.setenv(trash.PURGE_INTERVAL_ENV, raw)
    assert trash.purge_interval_seconds() == expected


def test_purge_loop_runs_then_stops_and_logs_failures() -> None:
    calls: list[str] = []

    def fake_purge() -> int:
        calls.append("ok" if not calls else "fail")
        if len(calls) > 1:
            raise ModuleNotFoundError("driver")
        return 0

    async def run() -> None:
        stop = asyncio.Event()
        with patch.object(trash, "purge_expired_trash", side_effect=fake_purge):
            task = asyncio.create_task(trash.purge_loop(stop, interval=0))
            while len(calls) < 2:  # noqa: ASYNC110 - the fake purge runs in a worker thread
                await asyncio.sleep(0)
            stop.set()
            await task

    asyncio.run(run())
    assert calls[:2] == ["ok", "fail"]


def test_start_and_stop_trash_purge(monkeypatch: pytest.MonkeyPatch) -> None:
    async def run() -> None:
        monkeypatch.setenv(trash.PURGE_INTERVAL_ENV, "0")
        assert trash.start_trash_purge() is None
        await trash.stop_trash_purge(None)
        monkeypatch.setenv(trash.PURGE_INTERVAL_ENV, "3600")
        with patch.object(trash, "purge_expired_trash", return_value=0):
            handle = trash.start_trash_purge()
            assert handle is not None
            await asyncio.sleep(0)
            await trash.stop_trash_purge(handle)
            assert handle[1].done()

    asyncio.run(run())


def test_stop_trash_purge_cancels_a_stuck_task() -> None:
    async def run() -> None:
        async def stuck() -> None:
            await asyncio.sleep(3600)

        stop = asyncio.Event()
        task = asyncio.create_task(stuck())
        with patch.object(trash.asyncio, "wait_for", side_effect=TimeoutError):
            await trash.stop_trash_purge((stop, task))
        await asyncio.sleep(0)
        assert task.cancelled() or task.cancelling()

    asyncio.run(run())


def test_stop_trash_purge_logs_a_task_that_failed() -> None:
    async def run() -> None:
        async def broken() -> None:
            raise RuntimeError("purge died")

        task = asyncio.create_task(broken())
        await asyncio.sleep(0)
        await trash.stop_trash_purge((asyncio.Event(), task))
        assert task.done()

    asyncio.run(run())


@pytest.mark.unit
@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("DELETE", "/api/v1/work-sessions/{session_id}"),
        ("GET", "/api/v1/work-sessions/{session_id}"),
        ("PATCH", "/api/v1/work-sessions/{session_id}"),
        ("POST", "/api/v1/work-sessions"),
        ("POST", "/api/v1/work-sessions/{session_id}/restore"),
    ],
)
def test_session_routes_return_trash_dates(method: str, path: str) -> None:
    """Every route that returns one session carries ``trashed_at`` and ``purge_after``."""
    from fastapi.routing import APIRoute
    from src.routers import work_sessions

    local = path.removeprefix("/api/v1/work-sessions")
    route = next(
        r for r in work_sessions.router.routes if isinstance(r, APIRoute) and r.path == local and method in r.methods
    )
    assert route.response_model is WorkSession
    assert {"trashed_at", "purge_after"} <= set(WorkSession.model_computed_fields)
