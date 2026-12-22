"""OurAirports runway headings for crosswind helpers (public domain)."""

from __future__ import annotations

import csv
import io
import os
from dataclasses import dataclass
from datetime import UTC, datetime

from .constants import DEFAULT_RUNWAYS_TTL_SEC, OURAIRPORTS_RUNWAYS_URL
from .fetch_bytes import fetch_bytes
from .ttl_cache import TtlCache


@dataclass(frozen=True)
class RunwayEnd:
    """
    One runway end with magnetic heading.

    Attributes
    ----------
    ident : object
        Field ``ident``.
    heading_deg : object
        Field ``heading_deg``.
    """

    ident: str
    heading_deg: float | None


@dataclass(frozen=True)
class Runway:
    """
    Runway pair keyed by airport ICAO ident.

    Attributes
    ----------
    airport_ident : object
        Field ``airport_ident``.
    length_ft : object
        Field ``length_ft``.
    surface : object
        Field ``surface``.
    low_end : object
        Field ``low_end``.
    high_end : object
        Field ``high_end``.
    """

    airport_ident: str
    length_ft: int | None
    surface: str | None
    low_end: RunwayEnd
    high_end: RunwayEnd


_runways_by_icao: TtlCache[dict[str, list[Runway]]] = TtlCache()
_ident_to_icao: TtlCache[dict[str, str]] = TtlCache()


def runways_ttl_sec() -> float:
    """
    Public helper ``runways_ttl_sec``.

    Returns
    -------
    object
        Return value.
    """
    raw = os.getenv("OURAIRPORTS_RUNWAYS_TTL_SEC", str(DEFAULT_RUNWAYS_TTL_SEC))
    try:
        return max(3600.0, float(raw))
    except ValueError:
        return float(DEFAULT_RUNWAYS_TTL_SEC)


def _parse_heading(value: str | None) -> float | None:
    """
    Internal helper ``_parse_heading``.

    ``_parse_heading``.

    Parameters
    ----------
    value : object
        Argument ``value``.

    Returns
    -------
    object
        Return value.
    """
    if not value or not str(value).strip():
        return None
    try:
        return float(value)
    except ValueError:
        return None


def parse_runways_csv(text: str) -> tuple[dict[str, list[Runway]], dict[str, str]]:
    """
    Index runways by ``airport_ident`` (often ICAO).

    Parameters
    ----------
    text : object
        Argument ``text``.

    Returns
    -------
    object
        Return value.

    Returns
    -------
    object
        Return value.
    """
    reader = csv.DictReader(io.StringIO(text))
    by_ident: dict[str, list[Runway]] = {}
    ident_map: dict[str, str] = {}
    for row in reader:
        ident = (row.get("airport_ident") or "").strip().upper()
        if not ident:
            continue
        try:
            length = int(row["length_ft"]) if row.get("length_ft") else None
        except (TypeError, ValueError):
            length = None
        runway = Runway(
            airport_ident=ident,
            length_ft=length,
            surface=(row.get("surface") or "").strip() or None,
            low_end=RunwayEnd(
                ident=(row.get("le_ident") or "").strip(),
                heading_deg=_parse_heading(row.get("le_heading_degT")),
            ),
            high_end=RunwayEnd(
                ident=(row.get("he_ident") or "").strip(),
                heading_deg=_parse_heading(row.get("he_heading_degT")),
            ),
        )
        by_ident.setdefault(ident, []).append(runway)
        if len(ident) == 4 and ident.isalpha():
            ident_map[ident] = ident
    return by_ident, ident_map


async def refresh_runways(*, url: str = OURAIRPORTS_RUNWAYS_URL) -> dict[str, list[Runway]]:
    """
    Public helper ``refresh_runways``.

    Parameters
    ----------
    url : object
        Argument ``url``.

    Returns
    -------
    object
        Return value.

    Returns
    -------
    object
        Return value.
    """
    text = (await fetch_bytes(url)).decode("utf-8", errors="replace")
    by_ident, ident_map = parse_runways_csv(text)
    _runways_by_icao.put(by_ident, fetched_at=datetime.now(UTC))
    _ident_to_icao.put(ident_map, fetched_at=datetime.now(UTC))
    return by_ident


async def get_runways_for_icao(icao: str, *, force: bool = False) -> list[Runway]:
    """
    Public helper ``get_runways_for_icao``.

    Parameters
    ----------
    icao : object
        Argument ``icao``.
    force : object
        Argument ``force``.

    Returns
    -------
    object
        Return value.

    Returns
    -------
    object
        Return value.
    """
    code = icao.strip().upper()
    ttl = runways_ttl_sec()
    if not force:
        cached = _runways_by_icao.get(ttl)
        if cached is not None:
            return list(cached.get(code, []))
    all_rows = await refresh_runways()
    return list(all_rows.get(code, []))


def runways_status() -> dict[str, object]:
    """
    Public helper ``runways_status``.

    Returns
    -------
    object
        Return value.
    """
    cached = _runways_by_icao.get(runways_ttl_sec())
    count = sum(len(v) for v in (cached or {}).values())
    return {
        "provider": "ourairports_runways",
        "url": OURAIRPORTS_RUNWAYS_URL,
        "ttl_sec": runways_ttl_sec(),
        "age_sec": _runways_by_icao.age_seconds(),
        "runway_count": count,
    }


def clear_runways_cache() -> None:
    """Public helper ``clear_runways_cache``."""
    _runways_by_icao.clear()
    _ident_to_icao.clear()
