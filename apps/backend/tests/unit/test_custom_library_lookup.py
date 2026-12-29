"""Convert still resolves library ids after the profile routes are gone (FR-102)."""

from __future__ import annotations

from collections.abc import Iterator
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

import pytest
from fastapi import HTTPException
from sqlalchemy import JSON, Boolean, Column, DateTime, Integer, MetaData, Table, Text, Uuid, create_engine, insert
from sqlalchemy.exc import OperationalError
from src.services import conversion_profiles_service as svc
from src.services.conversion_profiles_service import ConversionProfilesService

OWNER = uuid4()
OTHER = uuid4()


def _library_table() -> Table:
    return Table(
        "tac_library_assets",
        MetaData(),
        Column("id", Uuid(), primary_key=True),
        Column("user_id", Uuid(), nullable=False),
        Column("kind", Text()),
        Column("slug", Text()),
        Column("name", Text()),
        Column("engine_profile_id", Text()),
        Column("attached_national_line", Text()),
        Column("body", JSON()),
        Column("fork_of", Text()),
        Column("shared", Boolean()),
        Column("yaml_body", Text()),
        Column("status", Text()),
        Column("schema_version", Integer()),
        Column("created_at", DateTime()),
        Column("updated_at", DateTime()),
    )


@pytest.fixture
def add_row(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[Any]:
    url = f"sqlite+pysqlite:///{tmp_path / 'libraries.db'}"
    engine = create_engine(url)
    table = _library_table()
    table.create(engine)
    monkeypatch.setenv("DATABASE_URL", url)
    monkeypatch.setattr(svc, "_engine", None)
    # SQLite reflects UUID columns as text, so use the typed table here.
    monkeypatch.setattr(svc, "_tables", {svc.LIBRARY_ASSETS_TABLE: table})

    def _add(**overrides: Any) -> UUID:
        row = {
            "id": uuid4(),
            "user_id": OWNER,
            "kind": "conversion",
            "slug": "ops",
            "name": "Ops",
            "engine_profile_id": "annex3",
            "attached_national_line": "none",
            "body": {"rules": []},
            "shared": False,
            "yaml_body": "kind: conversion",
            "status": "activated",
            "schema_version": 2,
            "created_at": datetime.now(UTC),
        } | overrides
        with engine.begin() as conn:
            conn.execute(insert(table).values(**row))
        return row["id"]

    yield _add
    if svc._engine is not None:
        svc._engine.dispose()


def test_first_party_library_needs_no_database(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    asset = ConversionProfilesService(str(OWNER)).get_library_asset("LIB.CONVERSION.ICAO_2025")
    assert asset.access == "first_party"
    assert asset.kind == "conversion"


def test_owner_reads_a_custom_library(add_row: Any) -> None:
    asset_id = add_row()
    service = ConversionProfilesService(str(OWNER))
    asset = service.get_library_asset(str(asset_id))
    assert (asset.access, asset.status, asset.schema_version) == ("custom", "activated", 2)
    assert asset.body == {"rules": []}
    assert service.get_library_asset(str(asset_id)).id == str(asset_id)


def test_another_operator_needs_a_shared_library(add_row: Any) -> None:
    service = ConversionProfilesService(str(OTHER))
    with pytest.raises(HTTPException) as exc:
        service.get_library_asset(str(add_row()))
    assert exc.value.status_code == 403
    shared = service.get_library_asset(str(add_row(shared=True, status="draft", body=None, yaml_body=None)))
    assert (shared.status, shared.body, shared.yaml_body) == ("draft", {}, None)


def test_library_table_is_reflected_once(add_row: Any, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(svc, "_metadata", MetaData())
    monkeypatch.setattr(svc, "_tables", {})
    table = svc._table(svc.LIBRARY_ASSETS_TABLE)
    assert "yaml_body" in table.c
    assert svc._table(svc.LIBRARY_ASSETS_TABLE) is table


@pytest.mark.parametrize(("asset_id", "status_code"), [("not-a-library", 400), (str(uuid4()), 404)])
def test_unknown_library_ids(add_row: Any, asset_id: str, status_code: int) -> None:
    with pytest.raises(HTTPException) as exc:
        ConversionProfilesService(str(OWNER)).get_library_asset(asset_id)
    assert exc.value.status_code == status_code


def test_invalid_user_id_is_401() -> None:
    with pytest.raises(HTTPException) as exc:
        ConversionProfilesService("not-a-uuid")
    assert exc.value.status_code == 401


def test_database_failure_is_503(add_row: Any, monkeypatch: pytest.MonkeyPatch) -> None:
    asset_id = add_row()
    service = ConversionProfilesService(str(OWNER))
    service.get_library_asset(str(asset_id))

    class _DownEngine:
        def connect(self) -> None:
            raise OperationalError("select", {}, Exception("down"))

        def dispose(self) -> None:
            return None

    monkeypatch.setattr(svc, "_engine", _DownEngine())
    with pytest.raises(HTTPException) as exc:
        service.get_library_asset(str(asset_id))
    assert exc.value.status_code == 503


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("postgresql+asyncpg://db/x?ssl=require", "postgresql+psycopg://db/x?sslmode=require"),
        ("postgresql+psycopg2://db/x", "postgresql+psycopg://db/x"),
        ("postgresql://db/x", "postgresql+psycopg://db/x"),
        ("sqlite://", "sqlite://"),
    ],
)
def test_sync_database_url_forms(monkeypatch: pytest.MonkeyPatch, raw: str, expected: str) -> None:
    monkeypatch.setenv("DATABASE_URL", raw)
    assert svc._sync_database_url() == expected


def test_missing_database_url_is_503(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    with pytest.raises(HTTPException) as exc:
        svc._sync_database_url()
    assert exc.value.status_code == 503
