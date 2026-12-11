"""Per-station Tier 1 metric series for sparklines (F39 / FR-081).

Slices one station's observations into fixed-length time buckets and reuses
:func:`compute_tier1_dimensions` per bucket so each point carries the same
score, band, numerator and denominator the dashboard shows for a window.
Caching per ``(icao, metric, bucket)`` is a follow-up.
[Corpus: api §Station health] [Corpus: product §F39]
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any, Final

from src.services.station_health_metrics import WINDOW_SECONDS
from src.services.station_health_profile import load_station_health_profile
from src.services.station_health_schedule import get_station_schedule
from src.services.station_health_tier1 import compute_tier1_dimensions
from src.services.station_health_types import StationMeta, StationRecord

SERIES_METRICS: Final[tuple[str, ...]] = (
    "metar_availability",
    "metar_timeliness",
    "taf_availability",
    "taf_timeliness",
    "tac_syntax_validity",
    "iwxxm_xsd_pass",
    "iwxxm_schematron_pass",
    "metar_rule_conformance",
    "taf_rule_conformance",
)

BUCKET_SECONDS: Final[dict[str, int]] = {"1h": 3600, "1d": 86400}
DEFAULT_SERIES_WINDOW: Final[str] = "30d"
_DEFAULT_BUCKET: Final[dict[str, str]] = {"6h": "1h", "1d": "1h", "30d": "1d", "90d": "1d"}
_HOURLY_ALLOWED: Final[frozenset[str]] = frozenset({"6h", "1d"})


def resolve_series_params(
    metric: str,
    window: str | None,
    bucket: str | None,
) -> tuple[str, str, str]:
    """
    Validate and default the series query parameters.

    Parameters
    ----------
    metric : str
        Tier 1 metric id (one of :data:`SERIES_METRICS`).
    window : str | None
        ``6h``, ``1d``, ``30d`` or ``90d``; defaults to ``30d``.
    bucket : str | None
        ``1h`` or ``1d``; defaults to ``1h`` for ``6h`` / ``1d`` and ``1d``
        otherwise.

    Returns
    -------
    tuple[str, str, str]
        Normalised ``(metric, window_key, bucket)``.

    Raises
    ------
    ValueError
        Unknown metric, window or bucket, or ``bucket=1h`` with a 30d / 90d
        window (point cap of 90).

    Examples
    --------
    >>> resolve_series_params("metar_availability", None, None)
    ('metar_availability', '30d', '1d')
    """
    metric_key = (metric or "").strip().lower()
    if metric_key not in SERIES_METRICS:
        raise ValueError("metric must be one of: " + ", ".join(SERIES_METRICS))
    window_key = (window or DEFAULT_SERIES_WINDOW).strip().lower()
    if window_key not in WINDOW_SECONDS:
        raise ValueError("window must be 6h, 1d, 30d, or 90d")
    bucket_key = (bucket or _DEFAULT_BUCKET[window_key]).strip().lower()
    if bucket_key not in BUCKET_SECONDS:
        raise ValueError("bucket must be 1h or 1d")
    if bucket_key == "1h" and window_key not in _HOURLY_ALLOWED:
        raise ValueError("bucket 1h is only allowed with window 6h or 1d")
    return metric_key, window_key, bucket_key


def _floor_to_bucket(moment: datetime, bucket: str) -> datetime:
    """
    Floor a UTC instant to the start of its bucket.

    Parameters
    ----------
    moment : datetime
        Aware UTC instant.
    bucket : str
        ``1h`` or ``1d``.

    Returns
    -------
    datetime
        Bucket start.
    """
    if bucket == "1d":
        return moment.replace(hour=0, minute=0, second=0, microsecond=0)
    return moment.replace(minute=0, second=0, microsecond=0)


def bucket_starts(window_key: str, bucket: str, now: datetime) -> list[datetime]:
    """
    Return the ascending bucket start instants for one window.

    The last bucket is the current (partial) one that contains ``now``; the
    list has ``window / bucket`` entries (at least one).

    Parameters
    ----------
    window_key : str
        Window id.
    bucket : str
        Bucket id.
    now : datetime
        Aware clock.

    Returns
    -------
    list[datetime]
        Bucket starts, oldest first.

    Examples
    --------
    >>> from datetime import UTC, datetime
    >>> len(bucket_starts("6h", "1h", datetime(2026, 1, 1, 12, 30, tzinfo=UTC)))
    6
    """
    step = timedelta(seconds=BUCKET_SECONDS[bucket])
    count = max(1, WINDOW_SECONDS[window_key] // BUCKET_SECONDS[bucket])
    last = _floor_to_bucket(now.astimezone(UTC), bucket)
    return [last - step * offset for offset in range(count - 1, -1, -1)]


def _iso_z(moment: datetime) -> str:
    """
    Format an aware instant as ISO-8601 with a ``Z`` suffix.

    Parameters
    ----------
    moment : datetime
        Aware UTC instant.

    Returns
    -------
    str
        ISO string.
    """
    return moment.astimezone(UTC).isoformat().replace("+00:00", "Z")


def _pick_dimension(dimensions: list[dict[str, Any]], metric: str) -> dict[str, Any]:
    """
    Return the dimension row for ``metric``.

    Parameters
    ----------
    dimensions : list[dict[str, Any]]
        Output of :func:`compute_tier1_dimensions`.
    metric : str
        Metric id.

    Returns
    -------
    dict[str, Any]
        Matching row (empty dict when absent).
    """
    for row in dimensions:
        if row.get("id") == metric:
            return row
    return {}


def build_station_series(
    *,
    meta: StationMeta,
    records: list[StationRecord],
    metric: str,
    window_key: str,
    bucket: str,
    now: datetime | None = None,
) -> dict[str, Any]:
    """
    Build the series payload for one station and Tier 1 metric.

    Parameters
    ----------
    meta : StationMeta
        Registry row for the station.
    records : list[StationRecord]
        All retained observations for the station.
    metric : str
        Tier 1 metric id.
    window_key : str
        Window id (``6h`` / ``1d`` / ``30d`` / ``90d``).
    bucket : str
        Bucket id (``1h`` / ``1d``).
    now : datetime | None
        Optional clock (UTC); defaults to the current time.

    Returns
    -------
    dict[str, Any]
        ``icao``, ``metric``, ``window``, ``bucket``, ``computed_at`` and a
        fixed-length ``points`` list. Buckets with no expected and no actual
        records keep band ``n/a`` and a null score.

    Raises
    ------
    ValueError
        Unknown metric.
    """
    if metric not in SERIES_METRICS:
        raise ValueError("metric must be one of: " + ", ".join(SERIES_METRICS))
    clock = now.astimezone(UTC) if now is not None else datetime.now(UTC)
    step = timedelta(seconds=BUCKET_SECONDS[bucket])
    schedule = get_station_schedule(meta.icao)
    profile = load_station_health_profile()
    points: list[dict[str, Any]] = []
    for start in bucket_starts(window_key, bucket, clock):
        end = min(start + step, clock)
        rows = [row for row in records if start <= row.observed_at < end]
        dimension = _pick_dimension(
            compute_tier1_dimensions(
                icao=meta.icao,
                rows=rows,
                window_key=window_key,
                window_start=start,
                window_end=end,
                schedule=schedule,
                profile=profile,
            ),
            metric,
        )
        numerator = int(dimension.get("numerator") or 0)
        denominator = int(dimension.get("denominator") or 0)
        score = dimension.get("score_pct")
        band = str(dimension.get("band") or "n/a")
        if not rows and denominator == 0:
            score = None
            band = "n/a"
        points.append(
            {
                "t": _iso_z(start),
                "score_pct": None if score is None else float(score),
                "band": band,
                "numerator": numerator,
                "denominator": denominator,
            }
        )
    return {
        "icao": meta.icao,
        "metric": metric,
        "window": window_key,
        "bucket": bucket,
        "computed_at": _iso_z(clock),
        "points": points,
    }


__all__ = [
    "BUCKET_SECONDS",
    "DEFAULT_SERIES_WINDOW",
    "SERIES_METRICS",
    "bucket_starts",
    "build_station_series",
    "resolve_series_params",
]
