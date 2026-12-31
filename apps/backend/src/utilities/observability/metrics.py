"""Prometheus metrics of the app: requests and conversions."""

from __future__ import annotations

from typing import Any

from prometheus_client import Counter, Histogram

_METRICS: dict[str, Any] = {}


def _get_or_create_counter(name: str, documentation: str, labelnames: list[str]) -> Counter:
    """Give the counter with this name. The first call makes it.

    Parameters
    ----------
    name : str
        Name of the metric.
    documentation : str
        Help text of the metric.
    labelnames : list[str]
        Names of the labels.

    Returns
    -------
    Counter
        The same counter on every call.
    """
    if name not in _METRICS:
        try:
            _METRICS[name] = Counter(name, documentation, labelnames)
        except ValueError:
            # Metric already registered globally; retrieve from default REGISTRY
            from prometheus_client import REGISTRY

            _METRICS[name] = REGISTRY._names_to_collectors.get(name)
    return _METRICS[name]  # type: ignore[return-value]


def get_or_create_histogram(name: str, documentation: str, labelnames: list[str]) -> Histogram:
    """Give the histogram with this name. The first call makes it.

    Parameters
    ----------
    name : str
        Name of the metric.
    documentation : str
        Help text of the metric.
    labelnames : list[str]
        Names of the labels.

    Returns
    -------
    Histogram
        The same histogram on every call.

    Examples
    --------
    >>> first = get_or_create_histogram(name="example_seconds", documentation="Example", labelnames=["step"])
    >>> first is get_or_create_histogram(name="example_seconds", documentation="Example", labelnames=["step"])
    True
    """
    if name not in _METRICS:
        try:
            _METRICS[name] = Histogram(name, documentation, labelnames)
        except ValueError:
            # Metric already registered globally; retrieve from default REGISTRY
            from prometheus_client import REGISTRY

            _METRICS[name] = REGISTRY._names_to_collectors.get(name)
    return _METRICS[name]  # type: ignore[return-value]


HTTP_REQUESTS_TOTAL = _get_or_create_counter(
    name="http_requests_total",
    documentation="Total HTTP requests",
    labelnames=["service", "method", "endpoint", "status"],
)

HTTP_REQUEST_DURATION_SECONDS = get_or_create_histogram(
    name="http_request_duration_seconds",
    documentation="HTTP request latency in seconds",
    labelnames=["service", "method", "endpoint"],
)

METAR_CONVERSIONS_TOTAL = _get_or_create_counter(
    name="metar_conversions_total",
    documentation="Total METAR conversions by status",
    labelnames=["status", "iwxxm_version", "icao_region"],
)

METAR_CONVERSION_DURATION_SECONDS = get_or_create_histogram(
    name="metar_conversion_duration_seconds",
    documentation="METAR conversion duration in seconds",
    labelnames=["status", "iwxxm_version", "icao_region"],
)


def record_translation_metric(
    status: str,
    iwxxm_version: str,
    icao_region: str,
    duration_ms: int,
) -> None:
    """Count one conversion and record how long it took. Empty labels become ``unknown``.

    Parameters
    ----------
    status : str
        Result of the conversion.
    iwxxm_version : str
        IWXXM version of the output.
    icao_region : str
        ICAO region of the station.
    duration_ms : int
        Time in milliseconds. A negative time counts as 0.

    Examples
    --------
    >>> record_translation_metric(status="success", iwxxm_version="2025-2", icao_region="NAM", duration_ms=12)
    """
    safe_status = status or "unknown"
    safe_version = iwxxm_version or "unknown"
    safe_region = icao_region or "unknown"

    METAR_CONVERSIONS_TOTAL.labels(
        status=safe_status,
        iwxxm_version=safe_version,
        icao_region=safe_region,
    ).inc()

    METAR_CONVERSION_DURATION_SECONDS.labels(
        status=safe_status,
        iwxxm_version=safe_version,
        icao_region=safe_region,
    ).observe(max(duration_ms, 0) / 1000.0)
