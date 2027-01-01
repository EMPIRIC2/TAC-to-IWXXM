"""Store the newest live map reports and read them for one map view."""

from __future__ import annotations

import json
import os
from datetime import UTC
from typing import cast

from sqlalchemy import (
    Engine,
    delete,
    select,
    update,
)

from .models import LiveMapReport, PlaceJson, ReportJson
from .report_times import received_now, received_text, retention_cutoff, utc_text
from .table import (
    engine_for_url,
    geometry_json_column,
    geometry_kind_column,
    id_column,
    issues_json_column,
    iwxxm_column,
    latitude_column,
    live_map_reports,
    longitude_column,
    observed_at_column,
    place_key_column,
    product_column,
    radius_m_column,
    received_at_column,
    table_metadata,
    tac_column,
    translation_status_column,
)

_KEEP = 3


def _geometry(row: object) -> dict[str, object]:
    """Shape payload for one stored row.

    Parameters
    ----------
    row : object
        Query row with geometry columns.

    Returns
    -------
    dict[str, object]
        ``kind`` plus coordinates or radius when present.
    """
    kind = str(getattr(row, "geometry_kind", None) or "point")
    payload: dict[str, object] = {"kind": kind}
    raw = getattr(row, "geometry_json", None)
    if isinstance(raw, str) and raw.strip():
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            payload["coordinates"] = parsed
    radius = getattr(row, "radius_m", None)
    if isinstance(radius, (int, float)) and not isinstance(radius, bool):
        payload["radius_m"] = float(radius)
    return payload


def _issues(raw: object) -> list[str]:
    """Read stored issue notes.

    Parameters
    ----------
    raw : object
        JSON text or None.

    Returns
    -------
    list[str]
        Notes, or an empty list when none were stored.
    """
    if not isinstance(raw, str) or not raw.strip():
        return []
    parsed = json.loads(raw)
    if not isinstance(parsed, list):
        return []
    return [item for item in cast("list[object]", parsed) if isinstance(item, str) and item]


class LiveMapCache:
    """Last three reports per place and product.

    Attributes
    ----------
    _engine : Engine
        Database that holds the rows.
    _refreshing : bool
        True while a refresh holds the cache.
    """

    def __init__(self, engine: Engine) -> None:
        """
        Open a cache on an existing engine.

        Parameters
        ----------
        engine : Engine
            SQLite for the API process, or the product database when configured.
        """
        self._engine = engine
        self._refreshing = False
        if engine.dialect.name == "sqlite":
            table_metadata.create_all(engine)

    def begin_refresh(self) -> bool:
        """Return False when a refresh is already running.

        Returns
        -------
        bool
            False when a refresh is already running.
        """
        if self._refreshing:
            return False
        self._refreshing = True
        return True

    def end_refresh(self) -> None:
        """Allow the next refresh."""
        self._refreshing = False

    def status_of(self, report: LiveMapReport) -> str | None:
        """Return the stored translation status for one report.

        Parameters
        ----------
        report : LiveMapReport
            Report to look up.

        Returns
        -------
        str | None
            ``pending``, ``ready``, ``failed``, or None when the row is absent.
        """
        with self._engine.connect() as conn:
            row = conn.execute(
                select(translation_status_column).where(
                    place_key_column == report.place_key,
                    product_column == report.product,
                    observed_at_column == utc_text(value=report.observed_at),
                )
            ).first()
        if row is None or row[0] is None:
            return None
        return str(row[0])

    def store(self, report: LiveMapReport) -> None:
        """Keep the newest three in-window observations for this place and product.

        Reports older than :data:`~src.services.live_map_cache.report_times.RETENTION_HOURS` are ignored. A successful
        write also deletes any stored rows outside that window.

        Parameters
        ----------
        report : LiveMapReport
            Observation to keep.
        """
        if report.observed_at.astimezone(UTC) < retention_cutoff():
            return
        stamp = utc_text(value=report.observed_at)
        cutoff_stamp = utc_text(value=retention_cutoff())
        with self._engine.begin() as conn:
            existing = conn.execute(
                select(
                    tac_column, iwxxm_column, issues_json_column, translation_status_column, received_at_column
                ).where(
                    place_key_column == report.place_key,
                    product_column == report.product,
                    observed_at_column == stamp,
                )
            ).first()
            kept_iwxxm = report.iwxxm
            kept_issues = json.dumps(list(report.issues))
            kept_status = report.translation_status
            # A refresh of a stored row keeps the first receive time (FR-090).
            kept_received = existing[4] if existing is not None and existing[4] is not None else received_now()
            if (
                existing is not None
                and existing[0] == report.tac
                and existing[3] == "ready"
                and report.translation_status == "pending"
            ):
                kept_iwxxm = existing[1] if isinstance(existing[1], str) else None
                kept_issues = existing[2] if isinstance(existing[2], str) else "[]"
                kept_status = "ready"
            conn.execute(
                delete(live_map_reports).where(
                    place_key_column == report.place_key,
                    product_column == report.product,
                    observed_at_column == stamp,
                )
            )
            conn.execute(
                live_map_reports.insert().values(
                    place_key=report.place_key,
                    product=report.product,
                    observed_at=stamp,
                    tac=report.tac,
                    latitude=report.latitude,
                    longitude=report.longitude,
                    geometry_kind=report.geometry_kind,
                    geometry_json=json.dumps(report.coordinates) if report.coordinates else None,
                    radius_m=report.radius_m,
                    iwxxm=kept_iwxxm,
                    issues_json=kept_issues,
                    translation_status=kept_status,
                    received_at=kept_received,
                )
            )
            ids = conn.execute(
                select(id_column)
                .where(
                    place_key_column == report.place_key,
                    product_column == report.product,
                )
                .order_by(observed_at_column.desc())
            ).all()
            extra = [row[0] for row in ids[_KEEP:]]
            if extra:
                conn.execute(delete(live_map_reports).where(id_column.in_(extra)))
            conn.execute(delete(live_map_reports).where(observed_at_column < cutoff_stamp))

    def set_translation(
        self,
        report: LiveMapReport,
        iwxxm: str | None,
        issues: list[str],
        status: str,
    ) -> None:
        """Record a translation result for one stored report.

        Parameters
        ----------
        report : LiveMapReport
            Report that was translated.
        iwxxm : str | None
            XML, or None when translation failed.
        issues : list[str]
            Notes for the operator. Empty while the report is still pending.
        status : str
            ``ready`` or ``failed``.
        """
        with self._engine.begin() as conn:
            conn.execute(
                update(live_map_reports)
                .where(
                    place_key_column == report.place_key,
                    product_column == report.product,
                    observed_at_column == utc_text(value=report.observed_at),
                )
                .values(
                    iwxxm=iwxxm,
                    issues_json=json.dumps(issues),
                    translation_status=status,
                )
            )

    def query(
        self,
        *,
        west: float,
        south: float,
        east: float,
        north: float,
        products: set[str],
    ) -> list[PlaceJson]:
        """Return up to three in-window reports for each place inside the box.

        Parameters
        ----------
        west : float
            West edge in degrees.
        south : float
            South edge in degrees.
        east : float
            East edge in degrees.
        north : float
            North edge in degrees.
        products : set[str]
            Layer ids to include.

        Returns
        -------
        list[PlaceJson]
            Places inside the box, newest report first. Reports older than
            :data:`~src.services.live_map_cache.report_times.RETENTION_HOURS` are omitted.
        """
        if not products:
            return []
        cutoff_stamp = utc_text(value=retention_cutoff())
        with self._engine.connect() as conn:
            rows = conn.execute(
                select(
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
                    received_at_column,
                )
                .where(
                    product_column.in_(products),
                    latitude_column.is_not(None),
                    longitude_column.is_not(None),
                    latitude_column >= south,
                    latitude_column <= north,
                    longitude_column >= west,
                    longitude_column <= east,
                    observed_at_column >= cutoff_stamp,
                )
                .order_by(
                    place_key_column,
                    product_column,
                    observed_at_column.desc(),
                )
            ).all()
        grouped: dict[tuple[str, str], PlaceJson] = {}
        for row in rows:
            place_key = str(row.place_key)
            product = str(row.product)
            key = (place_key, product)
            current = grouped.get(key)
            if current is None:
                bucket: list[ReportJson] = []
                grouped[key] = {
                    "place_key": place_key,
                    "product": product,
                    "latitude": cast(float, row.latitude),
                    "longitude": cast(float, row.longitude),
                    "geometry": _geometry(row),
                    "reports": bucket,
                }
            else:
                bucket = current["reports"]
            if len(bucket) < _KEEP:
                issues = _issues(row.issues_json)
                bucket.append(
                    {
                        "observed_at": str(row.observed_at),
                        "tac": str(row.tac),
                        "iwxxm": str(row.iwxxm) if row.iwxxm else None,
                        "issues": issues,
                        "received_at": received_text(row.received_at),
                    }
                )
        return list(grouped.values())


def apply_refresh(cache: LiveMapCache, reports: list[LiveMapReport]) -> str:
    """Store reports unless a refresh is already running.

    Parameters
    ----------
    cache : LiveMapCache
        Cache to write.
    reports : list[LiveMapReport]
        Observations from one tile.

    Returns
    -------
    str
        ``stored`` or ``skipped``.
    """
    if not cache.begin_refresh():
        return "skipped"
    try:
        for report in reports:
            cache.store(report)
    finally:
        cache.end_refresh()
    return "stored"


def cache_from_env() -> LiveMapCache:
    """Open the cache from ``LIVE_MAP_CACHE_URL``, or memory when unset.

    Returns
    -------
    LiveMapCache
        Cache for this process.

    Examples
    --------
    >>> cache = cache_from_env()
    >>> cache.query(west=-1.0, south=-1.0, east=1.0, north=1.0, products={"metar"})
    []
    """
    return LiveMapCache(engine_for_url(os.getenv("LIVE_MAP_CACHE_URL")))
