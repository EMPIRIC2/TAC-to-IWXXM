"""SQLite stand-ins for the privacy tables and ``tac_work_sessions`` (TR-17 / TR-18)."""

from __future__ import annotations

from datetime import UTC, datetime
from itertools import count
from uuid import uuid4

import pytest
from sqlalchemy import Boolean, Column, DateTime, Integer, MetaData, Table, Text, Uuid, create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.pool import StaticPool
from src.services import privacy_store

_SEQ = count(1)


def _now() -> datetime:
    return datetime.now(UTC)


def _next_seq() -> int:
    return next(_SEQ)


def build_tables(metadata: MetaData) -> dict[str, Table]:
    """Same columns as migration 20261218_0014, with Python-side defaults."""
    consent = Table(
        "privacy_consent_records",
        metadata,
        Column("id", Uuid(), primary_key=True, default=uuid4),
        Column("client_id", Uuid(), nullable=False),
        Column("analytics", Boolean(), nullable=False),
        Column("error_reports", Boolean(), nullable=False),
        Column("source", Text(), nullable=False),
        Column("dnt", Boolean(), nullable=False, default=False),
        Column("policy_version", Text(), nullable=False),
        Column("recorded_at", DateTime(timezone=True), nullable=False, default=_now),
        Column("seq", Integer(), nullable=False, default=_next_seq),
    )
    events = Table(
        "usage_events",
        metadata,
        Column("id", Uuid(), primary_key=True, default=uuid4),
        Column("client_id", Uuid(), nullable=False),
        Column("name", Text(), nullable=False),
        Column("page", Text(), nullable=False),
        Column("product", Text()),
        Column("duration_ms", Integer()),
        Column("viewport_w", Integer()),
        Column("viewport_h", Integer()),
        Column("browser", Text()),
        Column("occurred_at", DateTime(timezone=True), nullable=False),
        Column("received_at", DateTime(timezone=True), nullable=False, default=_now),
    )
    errors = Table(
        "error_reports",
        metadata,
        Column("id", Uuid(), primary_key=True, default=uuid4),
        Column("client_id", Uuid(), nullable=False),
        Column("kind", Text(), nullable=False),
        Column("message", Text(), nullable=False),
        Column("page", Text(), nullable=False),
        Column("browser", Text()),
        Column("stack", Text()),
        Column("occurred_at", DateTime(timezone=True), nullable=False),
        Column("received_at", DateTime(timezone=True), nullable=False, default=_now),
    )
    sessions = Table(
        "tac_work_sessions",
        metadata,
        Column("id", Uuid(), primary_key=True, default=uuid4),
        Column("user_id", Uuid(), nullable=False),
        Column("title", Text()),
    )
    return {t.name: t for t in (consent, events, errors, sessions)}


def install_sqlite_store(monkeypatch: pytest.MonkeyPatch) -> tuple[Engine, dict[str, Table]]:
    """Point ``privacy_store`` at an in-memory SQLite engine with prebuilt tables."""
    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    metadata = MetaData()
    tables = build_tables(metadata)
    metadata.create_all(engine)
    monkeypatch.setenv("DATABASE_URL", "sqlite+pysqlite:///:memory:")
    privacy_store.reset_privacy_store_for_tests()
    monkeypatch.setattr(privacy_store, "_engine", engine)
    monkeypatch.setattr(privacy_store, "_tables", dict(tables))
    return engine, tables
