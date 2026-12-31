"""The ``live_map_reports`` table and the database that holds it."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import (
    Column,
    DateTime,
    Engine,
    Float,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    create_engine,
    func,
)
from sqlalchemy.pool import StaticPool

table_metadata = MetaData()

id_column: Column[int] = Column("id", Integer, primary_key=True, autoincrement=True)
place_key_column: Column[str] = Column("place_key", String(64), nullable=False)
product_column: Column[str] = Column("product", String(16), nullable=False)
observed_at_column: Column[str] = Column("observed_at", String(40), nullable=False)
tac_column: Column[str] = Column("tac", Text, nullable=False)
latitude_column: Column[float] = Column("latitude", Float, nullable=True)
longitude_column: Column[float] = Column("longitude", Float, nullable=True)
geometry_kind_column: Column[str] = Column("geometry_kind", String(16), nullable=True)
geometry_json_column: Column[str] = Column("geometry_json", Text, nullable=True)
radius_m_column: Column[float] = Column("radius_m", Float, nullable=True)
iwxxm_column: Column[str] = Column("iwxxm", Text, nullable=True)
issues_json_column: Column[str] = Column("issues_json", Text, nullable=True)
translation_status_column: Column[str] = Column("translation_status", String(16), nullable=True)
received_at_column: Column[datetime] = Column(
    "received_at",
    DateTime(timezone=True),
    nullable=True,
    server_default=func.now(),
)

live_map_reports = Table(
    "live_map_reports",
    table_metadata,
    id_column,
    place_key_column,
    product_column,
    observed_at_column,
    tac_column,
    latitude_column,
    longitude_column,
    geometry_kind_column,
    geometry_json_column,
    radius_m_column,
    iwxxm_column,
    issues_json_column,
    translation_status_column,
    received_at_column,
)


def _cache_url(url: str) -> str:
    """Rewrite a product database URL for the synchronous cache driver.

    Parameters
    ----------
    url : str
        Database URL.

    Returns
    -------
    str
        URL SQLAlchemy can open with psycopg.
    """
    raw = url.strip()
    if raw.startswith("postgresql+asyncpg://"):
        raw = "postgresql+psycopg://" + raw.removeprefix("postgresql+asyncpg://")
    elif raw.startswith("postgresql+psycopg2://"):
        raw = "postgresql+psycopg://" + raw.removeprefix("postgresql+psycopg2://")
    elif raw.startswith("postgresql://"):
        raw = "postgresql+psycopg://" + raw.removeprefix("postgresql://")
    if "ssl=require" in raw and "sslmode=" not in raw:
        raw = raw.replace("ssl=require", "sslmode=require")
    return raw


def engine_for_url(url: str | None) -> Engine:
    """Use one shared in-memory database when no URL is configured.

    Parameters
    ----------
    url : str | None
        Database URL, or None for process memory.

    Returns
    -------
    Engine
        SQLAlchemy engine for the cache.

    Examples
    --------
    >>> engine_for_url(url=None).dialect.name
    'sqlite'
    """
    raw = _cache_url(url or "")
    if not raw:
        return create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
    return create_engine(raw)
