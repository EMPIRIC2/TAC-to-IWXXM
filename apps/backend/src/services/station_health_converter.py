"""Converter figures per station for the Station health overview (FR-090).

What the store can give, from the stored observation rows of the period:

- ``received``: every stored report of the station in the period.
- ``converted_pct``: reports with ``convert_ok`` True ÷ ``received``. When no
  row of the station records a convert result (``convert_ok`` is None for
  all rows) the figure is not available and is ``None``.
- ``errors``: reports with ``convert_ok`` False (not converted).
- ``warnings``: converted reports that carry at least one issue code or a
  lint warning or error count above zero.
- ``top_issue``: the issue code seen on the most reports, with the first
  sentence of its message from ``config/rules/ISSUE_CATALOG.json`` as the
  label. The label is ``None`` when the code is not in the catalog.

[Corpus: fr FR-090..FR-097] [Corpus: domain]
"""

from __future__ import annotations

import json
import logging
import re
from collections import Counter
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Final, cast

from src.services.station_health_types import StationRecord

logger = logging.getLogger(__name__)

_CATALOG_PATH: Final[Path] = Path(__file__).resolve().parents[4] / "config" / "rules" / "ISSUE_CATALOG.json"
_PRODUCT_RE: Final[re.Pattern[str]] = re.compile(r"\{product\}")
# Any other format field, e.g. ``{token!r}``, has no value here, so it is dropped.
_PLACEHOLDER_RE: Final[re.Pattern[str]] = re.compile(r"\s*\{[^{}]*\}")


@dataclass(frozen=True, slots=True)
class TopIssue:
    """
    Most common issue of one station.

    Attributes
    ----------
    code : str
        Issue catalog code.
    label : str | None
        Short human label from the catalog, or ``None``.
    count : int
        Reports that carry the code.
    """

    code: str
    label: str | None
    count: int


@dataclass(frozen=True, slots=True)
class ConverterFigures:
    """
    Converter figures for one station in one period.

    Attributes
    ----------
    received : int
        Reports received.
    converted_pct : float | None
        Share converted, or ``None`` when no convert result is stored.
    errors : int
        Reports not converted.
    warnings : int
        Converted reports with at least one issue.
    top_issue : TopIssue | None
        Most common issue, or ``None``.
    """

    received: int
    converted_pct: float | None
    errors: int
    warnings: int
    top_issue: TopIssue | None


def _first_sentence(message: str) -> str:
    """
    Return the first sentence of a catalog message with placeholders replaced.

    Parameters
    ----------
    message : str
        Catalog ``message_template``.

    Returns
    -------
    str
        Short label (at most 120 characters).

    Examples
    --------
    >>> _first_sentence("This {product} is an amendment (AMD). Conversion can continue.")
    'This report is an amendment (AMD)'
    >>> _first_sentence("This report has a malformed remark group {token!r}.")
    'This report has a malformed remark group'
    """
    text = _PLACEHOLDER_RE.sub("", _PRODUCT_RE.sub("report", message.strip()))
    head = text.split(". ", 1)[0].rstrip(".")
    return head[:120]


@lru_cache(maxsize=1)
def issue_labels() -> dict[str, str]:
    """
    Load issue code labels from the issue catalog.

    Returns
    -------
    dict[str, str]
        Code to short label; empty when the catalog cannot be read.
    """
    try:
        loaded: object = json.loads(_CATALOG_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        logger.warning("issue catalog not readable at %s", _CATALOG_PATH)
        return {}
    issues = cast(dict[str, object], loaded).get("issues") if isinstance(loaded, dict) else None
    if not isinstance(issues, list):
        return {}
    out: dict[str, str] = {}
    for item in cast(list[object], issues):
        if not isinstance(item, dict):
            continue
        row = cast(dict[str, object], item)
        code, message = row.get("code"), row.get("message_template")
        if isinstance(code, str) and isinstance(message, str) and message.strip():
            out[code.upper()] = _first_sentence(message)
    return out


def _has_issue(row: StationRecord) -> bool:
    """
    Return True when a report carries at least one issue.

    Parameters
    ----------
    row : StationRecord
        Stored report.

    Returns
    -------
    bool
        Issue flag.
    """
    return bool(row.issue_codes) or row.lint_warning_count > 0 or row.lint_error_count > 0


def top_issue(rows: list[StationRecord]) -> TopIssue | None:
    """
    Return the issue code seen on the most reports (ties: code order).

    Parameters
    ----------
    rows : list[StationRecord]
        Stored reports.

    Returns
    -------
    TopIssue | None
        Most common issue, or ``None`` when no report has an issue code.
    """
    counts: Counter[str] = Counter(code for row in rows for code in row.issue_codes)
    if not counts:
        return None
    code, count = sorted(counts.items(), key=lambda item: (-item[1], item[0]))[0]
    return TopIssue(code=code, label=issue_labels().get(code), count=count)


def converter_figures(rows: list[StationRecord]) -> ConverterFigures:
    """
    Compute converter figures for one station.

    Parameters
    ----------
    rows : list[StationRecord]
        Stored reports of the station in the period.

    Returns
    -------
    ConverterFigures
        Received, converted share, errors, warnings and top issue.
    """
    received = len(rows)
    known = [row for row in rows if row.convert_ok is not None]
    converted = [row for row in known if row.convert_ok]
    converted_pct = round(100.0 * len(converted) / received, 1) if known else None
    return ConverterFigures(
        received=received,
        converted_pct=converted_pct,
        errors=len(known) - len(converted),
        warnings=sum(1 for row in converted if _has_issue(row)),
        top_issue=top_issue(rows),
    )


__all__ = ["ConverterFigures", "TopIssue", "converter_figures", "issue_labels", "top_issue"]
