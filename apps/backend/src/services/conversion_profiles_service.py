"""Read custom conversion and dissemination libraries saved by an operator.

The profile editing routes are gone (FR-102). Convert still resolves a custom
library id until ``conversion_library_id`` is removed.
"""

from __future__ import annotations

import logging
import os
from typing import Any, Literal, NoReturn, cast
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import MetaData, Table, create_engine, select
from sqlalchemy.engine import Engine
from sqlalchemy.exc import SQLAlchemyError
from tac2iwxxm.library_assets import get_first_party_library_asset

from ..schemas.conversion_profiles import LibraryAssetOut

logger = logging.getLogger(__name__)

LIBRARY_ASSETS_TABLE = "tac_library_assets"

_engine: Engine | None = None

_metadata = MetaData()

_tables: dict[str, Table] = {}


def _sync_database_url() -> str:
    """
    Read ``DATABASE_URL`` in the form the sync driver needs.

    Returns
    -------
    str
        SQLAlchemy URL for psycopg.
    """
    raw = (os.environ.get("DATABASE_URL") or "").strip()
    if not raw:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Library assets unavailable - missing DATABASE_URL",
        )
    if raw.startswith("postgresql+asyncpg://"):
        url = "postgresql+psycopg://" + raw.removeprefix("postgresql+asyncpg://")
    elif raw.startswith("postgresql+psycopg2://"):
        url = "postgresql+psycopg://" + raw.removeprefix("postgresql+psycopg2://")
    elif raw.startswith("postgresql://"):
        url = "postgresql+psycopg://" + raw.removeprefix("postgresql://")
    else:
        url = raw
    if "ssl=require" in url and "sslmode=" not in url:
        url = url.replace("ssl=require", "sslmode=require")
    return url


def _get_engine() -> Engine:
    """
    Return the process engine and create it on first use.

    Returns
    -------
    Engine
        SQLAlchemy engine.
    """
    global _engine
    if _engine is None:
        _engine = create_engine(_sync_database_url(), pool_pre_ping=True)
    return _engine


def _table(name: str) -> Table:
    """
    Reflect a table once.

    Parameters
    ----------
    name : str
        Table name.

    Returns
    -------
    Table
        Reflected table.
    """
    if name not in _tables:
        _tables[name] = Table(name, _metadata, autoload_with=_get_engine())
    return _tables[name]


def _handle_db_error(exc: Exception) -> NoReturn:
    """
    Log a database failure and answer 503.

    Parameters
    ----------
    exc : Exception
        Database error.

    Returns
    -------
    NoReturn
        Always raises.
    """
    logger.exception("library asset db error: %s", exc)
    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Profile storage unavailable",
    ) from exc


def _library_row_to_out(row: dict[str, Any]) -> LibraryAssetOut:
    """
    Map a ``tac_library_assets`` row to the read model.

    Parameters
    ----------
    row : dict[str, Any]
        Table row.

    Returns
    -------
    LibraryAssetOut
        Custom library asset.
    """
    body_candidate: Any = row.get("body")
    body: dict[str, Any] = cast(dict[str, Any], body_candidate) if isinstance(body_candidate, dict) else {}
    lifecycle: Literal["draft", "activated"] = "activated" if row.get("status") == "activated" else "draft"
    schema_raw = row.get("schema_version")
    yaml_raw = row.get("yaml_body")
    return LibraryAssetOut(
        id=str(row["id"]),
        kind=str(row["kind"]),  # type: ignore[arg-type]
        name=str(row["name"]),
        access="custom",
        engine_profile_id=str(row["engine_profile_id"]),
        attached_national_line=str(row["attached_national_line"]),
        body=body,
        fork_of=row.get("fork_of"),
        user_id=row["user_id"],
        slug=str(row["slug"]),
        shared=bool(row.get("shared")),
        created_at=row.get("created_at"),
        updated_at=row.get("updated_at"),
        yaml_body=str(yaml_raw) if isinstance(yaml_raw, str) else None,
        status=lifecycle,
        schema_version=int(schema_raw) if isinstance(schema_raw, int) else 1,
    )


class ConversionProfilesService:
    """
    Library lookups for one signed-in operator.

    Parameters
    ----------
    user_id : str
        Supabase user id.
    """

    def __init__(self, user_id: str) -> None:
        """
        Keep the caller's id for the ownership check.

        Parameters
        ----------
        user_id : str
            Supabase user id.

        Raises
        ------
        HTTPException
            401 when the id is not a UUID.
        """
        try:
            self.user_id = UUID(user_id)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid user identity",
            ) from exc

    def get_library_asset(self, asset_id: str) -> LibraryAssetOut:
        """
        Fetch a first-party or custom library asset.

        Parameters
        ----------
        asset_id : str
            First-party id (``LIB.*``) or the UUID of a custom asset.

        Returns
        -------
        LibraryAssetOut
            The asset.

        Raises
        ------
        HTTPException
            400 for an unknown id, 403 when another operator owns it, 404 when
            no row matches, 503 when storage is unavailable.
        """
        first = get_first_party_library_asset(asset_id)
        if first is not None:
            return LibraryAssetOut(
                id=first.id,
                kind=first.kind,
                name=first.name,
                access="first_party",
                engine_profile_id=first.engine_profile_id,
                attached_national_line=first.attached_national_line,
                body=dict(first.body),
                fork_of=first.fork_of,
                shared=True,
                status="activated",
                schema_version=1,
            )
        try:
            asset_uuid = UUID(asset_id)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="Unknown library asset id") from exc
        t = _table(LIBRARY_ASSETS_TABLE)
        try:
            with _get_engine().connect() as conn:
                row = conn.execute(select(t).where(t.c.id == asset_uuid)).mappings().first()
        except SQLAlchemyError as exc:
            _handle_db_error(exc)
        if row is None:
            raise HTTPException(status_code=404, detail="Library asset not found")
        if row["user_id"] != self.user_id and not row.get("shared"):
            raise HTTPException(status_code=403, detail="Library asset ownership required")
        return _library_row_to_out(dict(row))
