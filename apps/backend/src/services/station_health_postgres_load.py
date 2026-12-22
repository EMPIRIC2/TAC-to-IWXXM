"""Windowed Postgres load helpers for station health (F39)."""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import text
from sqlalchemy.engine import Engine

from src.services.station_health_aggregate import row_to_station_record
from src.services.station_health_metrics import window_timedelta
from src.services.station_health_search import registry_filter_sql
from src.services.station_health_types import StationMeta, StationRecord

logger = logging.getLogger(__name__)

_RECORD_SELECT = """
SELECT icao, product, observed_at, ingested_at, tac_text, source,
       solidus_count, missing_digit_count,
       lint_error_count, lint_warning_count, convert_ok,
       file_format, issue_codes
FROM station_tac_records
"""


def load_window_rows(
    engine: Engine,
    *,
    cutoff: datetime,
    product_filter: str | None,
    icao_filter: tuple[str, ...] | None = None,
    query: str | None = None,
) -> tuple[dict[str, dict[str, Any]], list[StationRecord]]:
    """
    Load registry rows and windowed TAC records from Postgres.

    The ``icao`` and ``q`` filters are pushed into the registry ``WHERE``
    clause and into a sub-select on the records query, not Python loops.

    Parameters
    ----------
    engine : object
        Sync SQLAlchemy engine.
    cutoff : object
        Inclusive lower bound for ``observed_at``.
    product_filter : object
        Optional product filter.
    icao_filter : tuple[str, ...] | None
        Parsed ``icao`` list filter.
    query : str | None
        Normalised ``q`` filter.

    Returns
    -------
    tuple[dict[str, dict[str, Any]], list[StationRecord]]
        Station map and observation rows.

    """
    where_sql, where_params = registry_filter_sql(icao_filter, query)
    registry_where = f"WHERE {where_sql} " if where_sql else ""
    record_clauses = ["observed_at >= :cutoff"]
    record_params: dict[str, Any] = {"cutoff": cutoff, **where_params}
    if product_filter:
        record_clauses.append("product = :product")
        record_params["product"] = product_filter
    if where_sql:
        record_clauses.append(f"icao IN (SELECT icao FROM station_registry WHERE {where_sql})")
    try:
        with engine.connect() as conn:
            station_rows = conn.execute(
                text(f"SELECT icao, name, country FROM station_registry {registry_where}ORDER BY icao ASC"),
                where_params,
            ).mappings()
            # Uppercase ICAO keys so registry joins match record_to_station_record.
            stations = {
                str(row["icao"]).strip().upper(): {
                    **dict(row),
                    "icao": str(row["icao"]).strip().upper(),
                }
                for row in station_rows
            }
            record_rows = conn.execute(
                text(_RECORD_SELECT + "WHERE " + " AND ".join(record_clauses)),
                record_params,
            ).mappings()
            records = [row_to_station_record(dict(row)) for row in record_rows]
    except Exception:
        logger.exception("station health list query failed")
        return {}, []
    return stations, records


def load_station(engine: Engine, icao: str) -> tuple[StationMeta, list[StationRecord]] | None:
    """
    Load one registry row and its retained observations from Postgres.

    Parameters
    ----------
    engine : Engine
        Sync SQLAlchemy engine.
    icao : str
        Upper-case station ICAO.

    Returns
    -------
    tuple[StationMeta, list[StationRecord]] | None
        Metadata and rows, or ``None`` when the station is unknown or the
        query fails.

    """
    code = (icao or "").strip().upper()
    try:
        with engine.connect() as conn:
            meta_row = (
                conn.execute(
                    text("SELECT icao, name, country FROM station_registry WHERE icao = :icao"),
                    {"icao": code},
                )
                .mappings()
                .first()
            )
            if meta_row is None:
                return None
            record_rows = conn.execute(
                text(_RECORD_SELECT + "WHERE icao = :icao AND observed_at >= :cutoff ORDER BY observed_at ASC"),
                {"icao": code, "cutoff": datetime.now(UTC) - window_timedelta("90d")},
            ).mappings()
            records = [row_to_station_record(dict(row)) for row in record_rows]
    except Exception:
        logger.exception("station health detail query failed for %s", code)
        return None
    country = meta_row.get("country")
    name = meta_row.get("name")
    meta = StationMeta(
        icao=code,
        name=str(name) if name is not None else None,
        country=str(country) if country is not None else None,
    )
    return meta, records


def search_registry(engine: Engine, query: str, *, limit: int) -> list[dict[str, Any]]:
    """
    Query the registry for typeahead candidates (ICAO prefix or name substring).

    Parameters
    ----------
    engine : Engine
        Sync SQLAlchemy engine.
    query : str
        Normalised ``q`` value.
    limit : int
        Maximum rows to fetch from SQL (the caller re-ranks).

    Returns
    -------
    list[dict[str, Any]]
        Registry rows with ``icao``, ``name`` and ``country``; empty on error.

    """
    where_sql, params = registry_filter_sql(None, query)
    try:
        with engine.connect() as conn:
            rows = conn.execute(
                text(
                    f"SELECT icao, name, country FROM station_registry WHERE {where_sql} ORDER BY icao ASC LIMIT :limit"
                ),
                {**params, "limit": int(limit)},
            ).mappings()
            return [dict(row) for row in rows]
    except Exception:
        logger.exception("station health search query failed")
        return []


__all__ = ["load_station", "load_window_rows", "search_registry"]
