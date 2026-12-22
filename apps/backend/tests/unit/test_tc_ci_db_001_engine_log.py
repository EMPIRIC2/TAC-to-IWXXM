"""TC-CI-DB-001: the database engine log line names the host only.

It used to log the first 50 characters of the URL, which holds the user name
and, for a short user name, the password.

[Corpus: tests] [Corpus: ops] [Corpus: env]
"""

from __future__ import annotations

import logging

import pytest
from src.services import database as db


@pytest.mark.asyncio
async def test_tc_ci_db_001_engine_log_has_no_credentials(
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    monkeypatch.setattr(db, "_engine", None)
    monkeypatch.setattr(db, "_async_session_maker", None)
    monkeypatch.setattr(db, "get_database_url", lambda: "postgresql+asyncpg://someuser:s3cret@db.example.test/app")
    monkeypatch.setattr(db, "create_async_engine", lambda *_args, **_kwargs: object())
    monkeypatch.setattr(db, "async_sessionmaker", lambda *_args, **_kwargs: object())
    with caplog.at_level(logging.INFO, logger=db.logger.name):
        await db.init_db_engine()
    assert "db.example.test" in caplog.text
    assert "someuser" not in caplog.text
    assert "s3cret" not in caplog.text
