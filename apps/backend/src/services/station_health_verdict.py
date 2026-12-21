"""Station verdict rules for the Station health overview (FR-090..FR-093).

No grade letters. A station meets a group when every metric of the group that
has a value is at or above the target. A metric with no value (``None``) does
not fail the group: it means the metric does not apply or cannot be measured.
[Corpus: fr FR-090..FR-097] [Corpus: ui-style]
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Final

METRIC_IDS: Final[tuple[str, ...]] = (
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
REPORTING_METRICS: Final[tuple[str, ...]] = METRIC_IDS[:4]
QUALITY_METRICS: Final[tuple[str, ...]] = METRIC_IDS[4:7]
WMO_METRICS: Final[tuple[str, ...]] = REPORTING_METRICS + QUALITY_METRICS

METRIC_LABELS: Final[dict[str, str]] = {
    "metar_availability": "METAR availability",
    "metar_timeliness": "METAR timeliness",
    "taf_availability": "TAF availability",
    "taf_timeliness": "TAF timeliness",
    "tac_syntax_validity": "TAC syntax valid",
    "iwxxm_xsd_pass": "IWXXM XSD pass",
    "iwxxm_schematron_pass": "IWXXM Schematron pass",
    "metar_rule_conformance": "METAR Annex 3 conformance",
    "taf_rule_conformance": "TAF Annex 3 conformance",
}

MetricMap = dict[str, float | None]


@dataclass(frozen=True, slots=True)
class LowestMetric:
    """
    The weakest metric of one station.

    Attributes
    ----------
    metric_id : str
        One of ``METRIC_IDS``.
    pct : float
        Metric value in percent.
    """

    metric_id: str
    pct: float


@dataclass(frozen=True, slots=True)
class StationVerdict:
    """
    Verdict flags for one station at the target.

    Attributes
    ----------
    reporting_met : bool
        Availability and timeliness at or above the target.
    quality_met : bool
        TAC syntax, IWXXM XSD and IWXXM Schematron at or above the target.
    wmo_met : bool
        All seven reporting and quality metrics at or above the target.
    lowest : LowestMetric | None
        Lowest of the nine metrics with a value, or ``None`` when none has one.
    """

    reporting_met: bool
    quality_met: bool
    wmo_met: bool
    lowest: LowestMetric | None


def metrics_from_dims(dims: Iterable[Mapping[str, object]], *, schematron_in_monitoring: bool) -> MetricMap:
    """
    Pick the nine metric values out of Tier 1 dimension rows.

    Parameters
    ----------
    dims : Iterable[Mapping[str, object]]
        Rows from ``compute_tier1_dimensions`` (``id`` and ``score_pct``).
    schematron_in_monitoring : bool
        When False the Schematron value is a stand-in copied from the XSD
        result, so it is reported as not measured (``None``).

    Returns
    -------
    MetricMap
        Metric id to percent, or ``None`` when not measured.

    Examples
    --------
    >>> metrics_from_dims([{"id": "metar_timeliness", "score_pct": 97.0}], schematron_in_monitoring=False)[
    ...     "metar_timeliness"
    ... ]
    97.0
    """
    out: MetricMap = dict.fromkeys(METRIC_IDS)
    for dim in dims:
        metric_id = str(dim.get("id") or "")
        score = dim.get("score_pct")
        if metric_id in out and isinstance(score, (int, float)) and not isinstance(score, bool):
            out[metric_id] = round(float(score), 2)
    if not schematron_in_monitoring:
        out["iwxxm_schematron_pass"] = None
    return out


def _group_met(metrics: Mapping[str, float | None], keys: tuple[str, ...], target: float) -> bool:
    """
    Return True when every metric in ``keys`` with a value is at or above ``target``.

    Parameters
    ----------
    metrics : Mapping[str, float | None]
        Metric values.
    keys : tuple[str, ...]
        Metric ids of the group.
    target : float
        Target percent.

    Returns
    -------
    bool
        Group verdict.
    """
    for key in keys:
        value = metrics.get(key)
        if value is not None and value < target:
            return False
    return True


def lowest_metric(metrics: Mapping[str, float | None]) -> LowestMetric | None:
    """
    Return the lowest of the nine metrics that has a value.

    Ties go to the metric that comes first in ``METRIC_IDS``.

    Parameters
    ----------
    metrics : Mapping[str, float | None]
        Metric values.

    Returns
    -------
    LowestMetric | None
        Lowest metric, or ``None`` when no metric has a value.
    """
    best: LowestMetric | None = None
    for key in METRIC_IDS:
        value = metrics.get(key)
        if value is None:
            continue
        if best is None or value < best.pct:
            best = LowestMetric(metric_id=key, pct=value)
    return best


def station_verdict(metrics: Mapping[str, float | None], target: float) -> StationVerdict:
    """
    Compute the verdict flags for one station.

    Parameters
    ----------
    metrics : Mapping[str, float | None]
        The nine metric values.
    target : float
        Target percent.

    Returns
    -------
    StationVerdict
        Reporting, quality and WMO verdicts plus the lowest metric.

    Examples
    --------
    >>> station_verdict({"metar_timeliness": 90.0}, 95.0).reporting_met
    False
    """
    reporting = _group_met(metrics, REPORTING_METRICS, target)
    quality = _group_met(metrics, QUALITY_METRICS, target)
    return StationVerdict(
        reporting_met=reporting,
        quality_met=quality,
        wmo_met=reporting and quality,
        lowest=lowest_metric(metrics),
    )


__all__ = [
    "METRIC_IDS",
    "METRIC_LABELS",
    "QUALITY_METRICS",
    "REPORTING_METRICS",
    "WMO_METRICS",
    "LowestMetric",
    "MetricMap",
    "StationVerdict",
    "lowest_metric",
    "metrics_from_dims",
    "station_verdict",
]
