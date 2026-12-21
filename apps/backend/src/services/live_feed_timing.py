"""Receive-time and lateness rules for the Live feed (FR-090, D-027).

Same rules and thresholds as Station health timeliness
(``station_health_tier1_core._metar_timely`` / ``_taf_timely``), read from the
Station health profile so both pages agree: a METAR or SPECI is timely when
received at most ``metar_timely_max_seconds`` after observation (and not more
than 15 minutes before it); a TAF is timely when received between
``taf_timely_max_before_validity_seconds`` and
``taf_timely_min_before_validity_seconds`` before its validity start. Anything
else is late. [Corpus: fr FR-090..FR-097] [Corpus: tech-spec TR-13..TR-16]
"""

from __future__ import annotations

import re
from datetime import UTC, datetime, timedelta

from src.services.station_health_profile import StationHealthProfile, load_station_health_profile

# Same clock-skew floor as ``station_health_tier1_core._metar_timely``.
_METAR_EARLY_LIMIT_SECONDS = -15 * 60
_TAF_VALID_RE = re.compile(r"\b(\d{2})(\d{2})/(\d{2})(\d{2})\b")


def parse_time(raw: object) -> datetime | None:
    """Parse ISO text to a UTC time.

    Parameters
    ----------
    raw : object
        ISO text with ``Z`` or an offset; naive text is read as UTC.

    Returns
    -------
    datetime | None
        UTC time, or None when the value is not a valid time.
    """
    if not isinstance(raw, str) or not raw.strip():
        return None
    try:
        value = datetime.fromisoformat(raw.strip().replace("Z", "+00:00"))
    except ValueError:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def iso_z(value: datetime) -> str:
    """Format a UTC time as ISO text with a ``Z`` suffix.

    Parameters
    ----------
    value : datetime
        Time with a timezone.

    Returns
    -------
    str
        ISO text.
    """
    return value.astimezone(UTC).isoformat().replace("+00:00", "Z")


def _month_candidate(base: datetime, months: int, day: int, hour: int) -> datetime | None:
    """Build a validity start in the month ``months`` away from ``base``.

    Parameters
    ----------
    base : datetime
        Observation (issue) time.
    months : int
        -1, 0 or 1.
    day : int
        Day of month from the TAC.
    hour : int
        Hour from the TAC (24 means midnight at the end of the day).

    Returns
    -------
    datetime | None
        Candidate time, or None when the day is not in that month.
    """
    index = base.year * 12 + base.month - 1 + months
    try:
        start = datetime(index // 12, index % 12 + 1, day, tzinfo=UTC)
    except ValueError:
        return None
    return start + timedelta(hours=hour)


def taf_validity_start(tac: str, observed_at: datetime) -> datetime | None:
    """Parse the TAF validity start ``DDHH/DDHH`` near the issue time.

    The day may fall in the previous or next month (month roll-over); the
    candidate closest to ``observed_at`` wins.

    Parameters
    ----------
    tac : str
        TAF text.
    observed_at : datetime
        Issue time of the TAF.

    Returns
    -------
    datetime | None
        Validity start in UTC, or None when the group is missing or invalid.
    """
    match = _TAF_VALID_RE.search(tac or "")
    if match is None:
        return None
    day, hour = int(match.group(1)), int(match.group(2))
    if not 1 <= day <= 31 or hour > 24:
        return None
    # Any three months in a row hold a 31-day month, so the list is never empty.
    candidates = [c for c in (_month_candidate(observed_at, m, day, hour) for m in (-1, 0, 1)) if c is not None]
    return min(candidates, key=lambda c: abs((c - observed_at).total_seconds()))


def lateness(
    product: str,
    tac: str,
    observed_at: datetime | None,
    received_at: datetime | None,
    profile: StationHealthProfile | None = None,
) -> tuple[bool | None, int | None, str | None]:
    """Decide whether one report arrived late (Station health thresholds).

    Parameters
    ----------
    product : str
        Lower-case product id.
    tac : str
        Report text (TAF validity comes from it).
    observed_at : datetime | None
        Observation or issue time.
    received_at : datetime | None
        When this app first stored the report.
    profile : StationHealthProfile | None
        Thresholds; default is the loaded Station health profile.

    Returns
    -------
    tuple[bool | None, int | None, str | None]
        ``(late, delay_minutes, delay_basis)``; all None when it cannot be told.
        ``delay_minutes`` is received minus observation time (METAR, SPECI) or
        minus validity start (TAF); negative means before.
    """
    if received_at is None or observed_at is None or product not in {"metar", "speci", "taf"}:
        return None, None, None
    rules = profile or load_station_health_profile()
    if product != "taf":
        seconds = (received_at - observed_at).total_seconds()
        timely = _METAR_EARLY_LIMIT_SECONDS <= seconds <= rules.metar_timely_max_seconds
        return not timely, int(seconds / 60), "observation"
    start = taf_validity_start(tac, observed_at)
    if start is None:
        return None, None, None
    lead = (start - received_at).total_seconds()
    timely = rules.taf_timely_min_before_validity_seconds <= lead <= rules.taf_timely_max_before_validity_seconds
    return not timely, int(-lead / 60), "validity"
