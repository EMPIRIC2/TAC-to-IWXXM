"""Findings of the TAC checks and the converter, in the shape every route returns.

[Corpus: api §Issues] [Corpus: fr FR-105]
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from typing import Any

from tac_validate.api import lint_with_profile
from tac_validate.issue_registry import issue_from

from src.models.public_api import Issue, Severity, Step

ICAO_PROFILE = "icao_2025"
_HINTS = {"MISSING_TERMINATOR": "End the report with =."}
_SEVERITIES: dict[str, Severity] = {"critical": "error", "error": "error", "warning": "warning"}


def severity_of(raw: object) -> Severity:
    """
    Map a severity of any package to one of the three of the API.

    Parameters
    ----------
    raw : object
        Text or enum member.

    Returns
    -------
    Severity
        ``error``, ``warning`` or ``info``.
    """
    return _SEVERITIES.get(str(getattr(raw, "value", raw) or "").strip().lower(), "info")


@dataclass(frozen=True)
class Finding:
    """
    One finding, with the place in the report that the stop point needs.

    Attributes
    ----------
    code : str
        Rule code.
    severity : Severity
        How serious it is.
    message : str
        What is wrong.
    step : Step
        Step that found it.
    hint : str | None
        How to fix it.
    location : str | None
        Kind of group, for example ``wind``.
    start : int | None
        First character.
    end : int | None
        Character after the last one.
    """

    code: str
    severity: Severity
    message: str
    step: Step
    hint: str | None = None
    location: str | None = None
    start: int | None = None
    end: int | None = None

    def issue(self) -> Issue:
        """
        Return the finding as an API issue.

        Returns
        -------
        Issue
            Issue without the internal location.
        """
        return Issue(
            code=self.code,
            severity=self.severity,
            message=self.message,
            hint=self.hint,
            step=self.step,
            start=self.start,
            end=self.end,
        )


def lint_findings(tac: str, product: str) -> list[Finding]:
    """
    Run the TAC rules on one text.

    Parameters
    ----------
    tac : str
        TAC text.
    product : str
        TAC product in upper case.

    Returns
    -------
    list[Finding]
        Findings in report order.
    """
    report = lint_with_profile(tac, product=product, profile=ICAO_PROFILE)
    return [
        Finding(
            code=item.code,
            severity=severity_of(item.severity),
            message=item.message,
            step="lint",
            hint=_HINTS.get(item.code),
            location=item.location,
            start=item.start,
            end=item.end,
        )
        for item in report.issues
    ]


def partial_decode_finding(residuals: Iterable[Any]) -> Finding | None:
    """
    Warn about text that the decoder could not read.

    Parameters
    ----------
    residuals : Iterable[Any]
        Undecoded spans in report order.

    Returns
    -------
    Finding | None
        One warning that spans them, or None without any.
    """
    spans = [item for item in residuals if item.text.strip()]
    if not spans:
        return None
    raw = issue_from("PARTIAL_DECODE", start=spans[0].start, end=spans[-1].end, location="decode")
    return Finding(
        code=raw.code,
        severity=severity_of(raw.severity),
        message=raw.message,
        step="decode",
        location=raw.location,
        start=raw.start,
        end=raw.end,
    )


__all__ = ["ICAO_PROFILE", "Finding", "lint_findings", "partial_decode_finding", "severity_of"]
