"""Station schedule registry for F39 Tier 1 availability (SH-001 / SH-002)."""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from functools import lru_cache
from pathlib import Path
from typing import Final, Literal, cast

OperatingKind = Literal["F", "P"]

_DEFAULT_SCHEDULE_PATH: Final[Path] = (
    Path(__file__).resolve().parents[4] / "config" / "profiles" / "station-health" / "schedules.json"
)


def _as_int(value: object, default: int = 0) -> int:
    """
    Coerce JSON scalar values to ``int``.

    Parameters
    ----------
    value : object
        Raw JSON value.
    default : int
        Fallback when coercion fails.

    Returns
    -------
    int
        Parsed integer.
    """
    if value is None or isinstance(value, bool):
        return default
    if isinstance(value, int):
        return value
    if isinstance(value, float):
        return int(value)
    if isinstance(value, str):
        try:
            return int(value)
        except ValueError:
            return default
    return default


@dataclass(frozen=True, slots=True)
class StationSchedule:
    """
    Observing schedule for one ICAO station.

    Attributes
    ----------
    icao : str
        Four-letter ICAO identifier.
    interval_minutes : int
        METAR interval (30 or 60).
    operating : OperatingKind
        ``F`` full 24 h or ``P`` partial hours.
    operating_hours_utc : tuple[tuple[int, int], ...] | None
        Inclusive UTC hour ranges ``(start, end)`` for partial stations.
        Both ends inclusive (0800-1700 → ``(8, 17)`` → 10 hourly slots).
    taf_type_hours : int | None
        Routine TAF validity length (9, 24, or 30). ``None`` (operator
        schedules only) means the station issues no routine TAF.
    """

    icao: str
    interval_minutes: int
    operating: OperatingKind
    operating_hours_utc: tuple[tuple[int, int], ...] | None
    taf_type_hours: int | None


def _repo_schedule_path() -> Path:
    """
    Resolve schedule JSON from env or the default config path.

    Returns
    -------
    Path
        Schedule registry path.
    """
    override = os.environ.get("STATION_HEALTH_SCHEDULE_PATH", "").strip()
    if override:
        return Path(override)
    return _DEFAULT_SCHEDULE_PATH


def _parse_schedule(icao: str, raw: dict[str, object]) -> StationSchedule | None:
    """
    Parse one schedule row.

    Parameters
    ----------
    icao : str
        Station key.
    raw : dict[str, object]
        JSON object.

    Returns
    -------
    StationSchedule | None
        Parsed schedule, or None when invalid.
    """
    interval = _as_int(raw.get("interval_minutes"))
    if interval not in {30, 60}:
        return None
    operating_raw = str(raw.get("operating") or "").strip().upper()
    if operating_raw not in {"F", "P"}:
        return None
    operating: OperatingKind = "F" if operating_raw == "F" else "P"
    hours_raw: object = raw.get("operating_hours_utc")
    hours: tuple[tuple[int, int], ...] | None = None
    if isinstance(hours_raw, list):
        parsed: list[tuple[int, int]] = []
        for item_obj in cast(list[object], hours_raw):
            if not isinstance(item_obj, list):
                continue
            pair = cast(list[object], item_obj)
            if len(pair) != 2:
                continue
            start = _as_int(pair[0], default=-1)
            end = _as_int(pair[1], default=-1)
            if 0 <= start <= end <= 23:
                parsed.append((start, end))
        hours = tuple(parsed) if parsed else None
    if operating == "P" and not hours:
        return None
    taf_type = _as_int(raw.get("taf_type_hours"))
    if taf_type not in {9, 24, 30}:
        return None
    return StationSchedule(
        icao=icao.upper(),
        interval_minutes=interval,
        operating=operating,
        operating_hours_utc=hours if operating == "P" else None,
        taf_type_hours=taf_type,
    )


@lru_cache(maxsize=4)
def load_schedule_registry(path_str: str | None = None) -> dict[str, StationSchedule]:
    """
    Load the schedule registry from disk.

    Parameters
    ----------
    path_str : str | None
        Optional path override (also used as cache key).

    Returns
    -------
    dict[str, StationSchedule]
        ICAO → schedule. Empty when the file is missing (fail-closed grey).
    """
    path = Path(path_str) if path_str else _repo_schedule_path()
    if not path.is_file():
        return {}
    try:
        payload_obj: object = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    if not isinstance(payload_obj, dict):
        return {}
    payload = cast(dict[object, object], payload_obj)
    out: dict[str, StationSchedule] = {}
    for key, value in payload.items():
        if not isinstance(value, dict):
            continue
        parsed = _parse_schedule(str(key), cast(dict[str, object], value))
        if parsed is not None:
            out[parsed.icao] = parsed
    return out


def clear_schedule_cache() -> None:
    """Clear the schedule registry LRU cache and the operator schedule snapshot (tests)."""
    from src.services.station_schedule_store import clear_schedule_snapshot

    load_schedule_registry.cache_clear()
    clear_schedule_snapshot()


def get_station_schedule(icao: str) -> StationSchedule | None:
    """
    Return the schedule for ``icao``, or None when absent (SH-001 grey).

    Operator schedules stored in the database (FR-094) come first; the file
    registry is the fallback. [Corpus: fr FR-094]

    Parameters
    ----------
    icao : str
        Station ICAO.

    Returns
    -------
    StationSchedule | None
        Schedule row or None.
    """
    from src.services.station_schedule_store import schedule_snapshot

    code = icao.strip().upper()
    return schedule_snapshot().get(code) or load_schedule_registry().get(code)


def _hour_in_operating(hour: int, schedule: StationSchedule) -> bool:
    """
    Return whether a UTC hour is inside operating hours.

    Parameters
    ----------
    hour : int
        Hour of day 0-23.
    schedule : StationSchedule
        Station schedule.

    Returns
    -------
    bool
        True when the hour is expected.
    """
    if schedule.operating == "F":
        return True
    hours = schedule.operating_hours_utc or ()
    return any(start <= hour <= end for start, end in hours)


def expected_metar_slots(
    schedule: StationSchedule,
    *,
    window_start: datetime,
    window_end: datetime,
) -> int:
    """
    Count expected METAR slots in ``[window_start, window_end)`` (SH-002).

    Parameters
    ----------
    schedule : StationSchedule
        Station schedule.
    window_start : datetime
        Inclusive window start (UTC).
    window_end : datetime
        Exclusive window end (UTC).

    Returns
    -------
    int
        Expected non-NIL METAR slots.
    """
    start = window_start.astimezone(UTC)
    end = window_end.astimezone(UTC)
    if end <= start:
        return 0
    step = timedelta(minutes=schedule.interval_minutes)
    # Align to interval boundary at or after start.
    minute = start.minute - (start.minute % schedule.interval_minutes)
    cursor = start.replace(minute=minute, second=0, microsecond=0)
    if cursor < start:
        cursor += step
    count = 0
    while cursor < end:
        if _hour_in_operating(cursor.hour, schedule):
            count += 1
        cursor += step
    return count


def expected_taf_cycles(
    schedule: StationSchedule,
    *,
    window_start: datetime,
    window_end: datetime,
) -> int:
    """
    Count expected TAF issuance cycles in the window.

    CAR/SAM 24/30-h TAFs use 00/06/12/18Z. 9-h TAFs use every 3 hours.

    Parameters
    ----------
    schedule : StationSchedule
        Station schedule.
    window_start : datetime
        Inclusive window start (UTC).
    window_end : datetime
        Exclusive window end (UTC).

    Returns
    -------
    int
        Expected TAF cycles.
    """
    start = window_start.astimezone(UTC)
    end = window_end.astimezone(UTC)
    if end <= start or schedule.taf_type_hours is None:
        return 0
    hours = (0, 6, 12, 18) if schedule.taf_type_hours in {24, 30} else tuple(range(0, 24, 3))
    cursor = start.replace(minute=0, second=0, microsecond=0)
    if cursor < start:
        cursor += timedelta(hours=1)
    count = 0
    while cursor < end:
        if cursor.hour in hours and _hour_in_operating(cursor.hour, schedule):
            count += 1
        cursor += timedelta(hours=1)
    return count


__all__ = [
    "StationSchedule",
    "clear_schedule_cache",
    "expected_metar_slots",
    "expected_taf_cycles",
    "get_station_schedule",
    "load_schedule_registry",
]
