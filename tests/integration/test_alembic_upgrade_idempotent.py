"""Alembic upgrade idempotency: empty DB → head; second ``upgrade head`` is a no-op.

Requires Docker (testcontainers) or ``DATABASE_URL`` pointing at an empty disposable
Postgres. Skips when neither is available (local without Docker).
"""

from __future__ import annotations

import os
from collections.abc import Iterator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import IntegrityError

_REPO_ROOT = Path(__file__).resolve().parents[2]
_BACKEND = _REPO_ROOT / "apps" / "backend"
_ALEMBIC_INI = _BACKEND / "alembic.ini"

REQUIRED_SESSION_COLUMNS = frozenset(
    {
        "id",
        "user_id",
        "product",
        "status",
        "title",
        "manual_tac",
        "pending_files",
        "converted_results",
        "errors",
        "issues",
        "conversion_params",
        "kv_upload_key",
        "deleted_at",
        "created_at",
        "updated_at",
    }
)


def _to_psycopg_url(url: str) -> str:
    """Normalize container/env URLs to SQLAlchemy psycopg v3 dialect."""
    if url.startswith("postgresql+asyncpg://"):
        return "postgresql+psycopg://" + url.removeprefix("postgresql+asyncpg://")
    if url.startswith("postgresql+psycopg2://"):
        return "postgresql+psycopg://" + url.removeprefix("postgresql+psycopg2://")
    if url.startswith("postgresql://"):
        return "postgresql+psycopg://" + url.removeprefix("postgresql://")
    return url


@pytest.fixture(scope="module")
def alembic_database_url() -> Iterator[str]:
    """Prefer ``ALEMBIC_TEST_DATABASE_URL``, else testcontainers Postgres 16."""
    from_env = os.environ.get("ALEMBIC_TEST_DATABASE_URL", "").strip()
    if from_env:
        yield _to_psycopg_url(from_env)
        return

    try:
        from testcontainers.postgres import PostgresContainer
    except ImportError:
        pytest.skip("testcontainers not installed")

    try:
        with PostgresContainer("postgres:16") as postgres:
            yield _to_psycopg_url(postgres.get_connection_url())
    except Exception as exc:
        pytest.skip(f"Postgres container unavailable: {exc}")


def _alembic_config(url: str) -> Config:
    assert _ALEMBIC_INI.is_file(), f"missing {_ALEMBIC_INI}"
    cfg = Config(str(_ALEMBIC_INI))
    cfg.set_main_option("script_location", str(_BACKEND / "alembic"))
    cfg.set_main_option("sqlalchemy.url", url)
    return cfg


def _run_upgrade(url: str, revision: str = "head") -> None:
    command.upgrade(_alembic_config(url), revision)


def _empty_database(engine: Engine) -> None:
    """Disposable: wipe the public schema so the upgrade starts from empty."""
    with engine.begin() as conn:
        conn.execute(text("DROP SCHEMA IF EXISTS public CASCADE"))
        conn.execute(text("CREATE SCHEMA public"))


def _schema(engine: Engine) -> dict[str, list[tuple[str, ...]]]:
    """Columns, constraints and indexes of every table, by table name."""
    query = """
        SELECT table_name, 'column', column_name, data_type, is_nullable, coalesce(column_default, '')
        FROM information_schema.columns WHERE table_schema = 'public'
        UNION ALL
        SELECT conrelid::regclass::text, 'constraint', conname, pg_get_constraintdef(oid), '', ''
        FROM pg_constraint WHERE connamespace = 'public'::regnamespace
        UNION ALL
        SELECT tablename, 'index', indexname, indexdef, '', ''
        FROM pg_indexes WHERE schemaname = 'public'
        ORDER BY 1, 2, 3
    """
    tables: dict[str, list[tuple[str, ...]]] = {}
    with engine.connect() as conn:
        for table, *details in conn.execute(text(query)):
            tables.setdefault(table, []).append(tuple(details))
    return tables


@pytest.mark.integration
def test_alembic_upgrade_head_twice_idempotent(alembic_database_url: str) -> None:
    url = alembic_database_url
    engine = create_engine(url)

    _empty_database(engine)
    _run_upgrade(url)
    _run_upgrade(url)  # second pass must be a no-op (Alembic version table)

    insp = inspect(engine)
    assert "tac_work_sessions" in insp.get_table_names()
    cols = {c["name"] for c in insp.get_columns("tac_work_sessions")}
    missing = REQUIRED_SESSION_COLUMNS - cols
    assert not missing, f"tac_work_sessions missing columns: {sorted(missing)}"

    assert "iwxxm_ingest_results" in insp.get_table_names()
    assert "iwxxm_ingest_quarantine" in insp.get_table_names()

    with engine.connect() as conn:
        ver = conn.execute(text("SELECT version_num FROM alembic_version")).scalar_one()
        assert ver  # at head
        # Product CHECK includes swxa (F28 / deepen).
        check_rows = conn.execute(
            text(
                """
                SELECT pg_get_constraintdef(oid)
                FROM pg_constraint
                WHERE conrelid = 'public.tac_work_sessions'::regclass
                  AND contype = 'c'
                """
            )
        ).fetchall()
        check_sql = " ".join(row[0] for row in check_rows)
        assert "swxa" in check_sql
        assert "auth.users" not in check_sql


@pytest.mark.integration
@pytest.mark.parametrize(
    ("before_rev", "drop_rev", "count", "seed"),
    [
        (
            "20261220_0043",
            "20261228_0044",
            10,
            "INSERT INTO tac_profile_overlays (user_id, slug, base_profile_id, signature) "
            "VALUES (gen_random_uuid(), 'mine', 'annex3', 'x')",
        ),
        (
            "20261228_0044",
            "20261228_0045",
            4,
            "INSERT INTO dissemination_station_defaults (user_id, icao) VALUES ('u', 'TTPP')",
        ),
        (
            "20261228_0045",
            "20261228_0046",
            1,
            "INSERT INTO tac_library_assets (user_id, slug, name, kind, engine_profile_id, attached_national_line) "
            "VALUES (gen_random_uuid(), 'mine', 'Mine', 'conversion', 'ICAO_2025', 'ICAO')",
        ),
    ],
)
def test_tc_route_003_unused_tables_drop_and_come_back_empty(
    alembic_database_url: str, before_rev: str, drop_rev: str, count: int, seed: str
) -> None:
    """TC-ROUTE-003: each revision drops its tables only; downgrade restores their exact shape."""
    url = alembic_database_url
    engine = create_engine(url)
    script = ScriptDirectory.from_config(_alembic_config(url))
    dropped = set(script.get_revision(drop_rev).module.DROPPED_TABLES)
    assert len(dropped) == count

    _empty_database(engine)
    _run_upgrade(url, before_rev)
    before = _schema(engine)
    assert dropped <= before.keys()
    with engine.begin() as conn:
        conn.execute(text(seed))

    _run_upgrade(url, drop_rev)
    after = _schema(engine)
    assert after == {name: rows for name, rows in before.items() if name not in dropped}

    command.downgrade(_alembic_config(url), before_rev)
    assert _schema(engine) == before
    with engine.connect() as conn:
        for table in dropped:
            assert (
                conn.execute(text(f"SELECT count(*) FROM {table}")).scalar_one() == 0
            ), table
    _run_upgrade(url)


def _insert_session(engine: Engine, product: str) -> None:
    with engine.begin() as conn:
        conn.execute(
            text(
                "INSERT INTO tac_work_sessions (user_id, product, status) "
                "VALUES (gen_random_uuid(), :product, 'finished')"
            ),
            {"product": product},
        )


def _session_products(engine: Engine) -> list[str]:
    query = "SELECT product FROM tac_work_sessions ORDER BY product"
    with engine.connect() as conn:
        return list(conn.execute(text(query)).scalars())


@pytest.mark.integration
def test_work_sessions_accept_vona(alembic_database_url: str) -> None:
    """History saves VONA as VONA; rows that are there stay as they are (FR-061, FR-088)."""
    url = alembic_database_url
    engine = create_engine(url)
    _empty_database(engine)
    _run_upgrade(url, "20261228_0046")
    before = _schema(engine)
    _insert_session(engine, "sigmet")
    with pytest.raises(IntegrityError):
        _insert_session(engine, "vona")

    _run_upgrade(url)
    _insert_session(engine, "vona")
    assert _session_products(engine) == ["sigmet", "vona"]
    with pytest.raises(IntegrityError):
        _insert_session(engine, "other")

    command.downgrade(_alembic_config(url), "20261228_0046")
    assert _schema(engine) == before
    assert _session_products(engine) == ["sigmet", "sigmet"]
    _run_upgrade(url)
