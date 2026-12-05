"""Tier 1 dimension types and helpers (F39 / SH-00x)."""

from __future__ import annotations

import contextlib
import re
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Final, Literal

from src.services.station_health_profile import StationHealthProfile
from src.services.station_health_types import StationRecord

Band = Literal["A", "B", "C", "F", "black", "pink", "grey", "n/a"]

_NIL_RE: Final[re.Pattern[str]] = re.compile(r"\bNIL\b", re.IGNORECASE)
_TAF_VALID_RE: Final[re.Pattern[str]] = re.compile(
    r"\b(?P<fd>\d{2})(?P<fh>\d{2})/(?P<td>\d{2})(?P<th>\d{2})\b",
)


@dataclass(frozen=True, slots=True)
class Tier1Dimension:
    """
    One Tier 1 metric for a station window.

    Attributes
    ----------
    id : str
        Metric id.
    label : str
        Operator label.
    score_pct : float | None
        0-100+ percent when computable.
    band : Band
        Traffic-light / WDQMS-style band.
    numerator : int
        Pass / received / actual count.
    denominator : int
        Expected or received denominator.
    source : str
        Citation string.
    notes : str
        Operator notes (e.g. T2I-observed, missing schedule).
    schematron_commit : str | None
        Pinned commit when applicable.
    """

    id: str
    label: str
    score_pct: float | None
    band: Band
    numerator: int
    denominator: int
    source: str
    notes: str = ""
    schematron_commit: str | None = None


def availability_band(pct: float, profile: StationHealthProfile) -> Band:
    """
    Map availability percent to WDQMS / ICAO bands (SH-004).

    Parameters
    ----------
    pct : float
        Availability percent (may exceed 100).
    profile : StationHealthProfile
        Threshold profile.

    Returns
    -------
    Band
        Band token.
    """
    if pct > 100.0:
        return "pink"
    if pct <= 0.0:
        return "black"
    if pct >= profile.icao_availability_compliant_pct:
        return "A"
    if pct >= profile.wdqms_normal_pct:
        return "B"
    if pct >= profile.wdqms_orange_pct:
        return "C"
    return "F"


def rate_band(pct: float | None, *, compliant: float) -> Band:
    """
    Map a rate (timeliness / validity) to A/F or n/a.

    Parameters
    ----------
    pct : float | None
        Rate percent, or None when not applicable.
    compliant : float
        Compliant threshold.

    Returns
    -------
    Band
        Band token.
    """
    if pct is None:
        return "n/a"
    if pct >= compliant:
        return "A"
    return "F"


def _is_nil(tac_text: str) -> bool:
    """
    Return True when the TAC body is a NIL report.

    Parameters
    ----------
    tac_text : str
        TAC text.

    Returns
    -------
    bool
        NIL flag.
    """
    return bool(_NIL_RE.search(tac_text or ""))


def _metar_timely(row: StationRecord, *, max_delay_s: int) -> bool:
    """
    Evaluate METAR timeliness from ingested_at - observed_at (SH-010).

    Parameters
    ----------
    row : StationRecord
        Observation.
    max_delay_s : int
        Max timely delay seconds.

    Returns
    -------
    bool
        True timely, False late (including large negative clock skew).
    """
    delay = (row.ingested_at - row.observed_at).total_seconds()
    if delay < -15 * 60:
        return False
    return delay <= max_delay_s


def _taf_validity_start(row: StationRecord) -> datetime | None:
    """
    Parse TAF validity start from TAC text using observed day context.

    Parameters
    ----------
    row : StationRecord
        TAF observation.

    Returns
    -------
    datetime | None
        Validity start UTC, when parseable.
    """
    match = _TAF_VALID_RE.search(row.tac_text or "")
    if not match:
        return None
    day = int(match.group("fd"))
    hour = int(match.group("fh"))
    base = row.observed_at.astimezone(UTC)
    # Clamp day into the observed month when possible; else keep base day.
    use_day = day if 1 <= day <= 28 else min(base.day, 28)
    start = base.replace(day=use_day, hour=hour, minute=0, second=0, microsecond=0)
    if day <= 28:
        with contextlib.suppress(ValueError):  # pragma: no cover - month-length edge
            start = base.replace(day=day, hour=hour, minute=0, second=0, microsecond=0)
    if start < base - timedelta(days=20):
        month = base.month + 1 if base.month < 12 else 1
        year = base.year if base.month < 12 else base.year + 1
        try:
            start = start.replace(year=year, month=month, day=min(day, 28))
        except ValueError:  # pragma: no cover - calendar edge
            return None
    return start


def _taf_timely(row: StationRecord, profile: StationHealthProfile) -> bool | None:
    """
    Evaluate TAF timeliness vs validity start (SH-011).

    Timely when received between max and min seconds before validity start
    (CAR/CMO: 60-30 min before).

    Parameters
    ----------
    row : StationRecord
        TAF row.
    profile : StationHealthProfile
        Thresholds.

    Returns
    -------
    bool | None
        Timely flag, or None when validity cannot be parsed.
    """
    start = _taf_validity_start(row)
    if start is None:
        return None
    lead = (start - row.ingested_at).total_seconds()
    return profile.taf_timely_min_before_validity_seconds <= lead <= profile.taf_timely_max_before_validity_seconds


def _syntax_ok(row: StationRecord) -> bool:
    """
    Approximate TAC syntax validity from stored lint errors.

    Parameters
    ----------
    row : StationRecord
        Observation.

    Returns
    -------
    bool
        True when no lint errors recorded.
    """
    return int(row.lint_error_count or 0) == 0


def _xsd_ok(row: StationRecord) -> bool | None:
    """
    IWXXM XSD pass from convert_ok when known.

    Parameters
    ----------
    row : StationRecord
        Observation.

    Returns
    -------
    bool | None
        Pass flag, or None when unknown.
    """
    if row.convert_ok is None:
        return None
    return bool(row.convert_ok)


def _dim(
    *,
    metric_id: str,
    label: str,
    numerator: int,
    denominator: int,
    band: Band,
    profile: StationHealthProfile,
    notes: str = "",
    score_pct: float | None = None,
    schematron_commit: str | None = None,
) -> Tier1Dimension:
    """
    Build one dimension row.

    Parameters
    ----------
    metric_id : str
        Metric id.
    label : str
        Label.
    numerator : int
        Numerator.
    denominator : int
        Denominator.
    band : Band
        Band.
    profile : StationHealthProfile
        Profile for citations.
    notes : str
        Notes.
    score_pct : float | None
        Optional explicit score.
    schematron_commit : str | None
        Optional Schematron commit.

    Returns
    -------
    Tier1Dimension
        Dimension payload.
    """
    return Tier1Dimension(
        id=metric_id,
        label=label,
        score_pct=score_pct,
        band=band,
        numerator=numerator,
        denominator=denominator,
        source=profile.sources.get(metric_id, ""),
        notes=notes,
        schematron_commit=schematron_commit,
    )



__all__ = [
    "Band",
    "Tier1Dimension",
    "_dim",
    "_is_nil",
    "_metar_timely",
    "_syntax_ok",
    "_taf_timely",
    "_taf_validity_start",
    "_xsd_ok",
    "availability_band",
    "rate_band",
]
