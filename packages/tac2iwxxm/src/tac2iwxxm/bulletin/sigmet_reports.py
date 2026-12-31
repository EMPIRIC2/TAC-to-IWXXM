"""Find each SIGMET in the text of a bulletin."""

from __future__ import annotations

import re

from tac2iwxxm.bulletin.report_patterns import TAC_CONVECTIVE_SIGMET, TAC_SIGMET, TAC_US_DOMESTIC_WS_SIGMET

_GLUED_SIGMET_AHL = re.compile(
    r"(?<=\S)(?=(?:WS|WV|WC)[A-Z]{2}\d{2}\s+[A-Z]{4}\s+\d{6}\b)",
)


def _unglue_sigmet_ahl(text: str) -> str:
    """
    Insert a newline before an AHL glued onto the previous token.

    Parameters
    ----------
    text : str
        Bulletin body after the first heading.

    Returns
    -------
    str
        Body with glued ``…FL330.WSUS32…`` boundaries separated.
    """
    return _GLUED_SIGMET_AHL.sub("\n", text)


def _span_overlaps_prior(start: int, last_end: int) -> bool:
    """
    Return True when a candidate span starts inside a prior exclusive-end span.

    Abutting spans (``start == last_end``) are not overlaps and must both be kept
    so consecutive SIGMET reports in one paste stay distinct.

    Parameters
    ----------
    start : int
        Candidate match start offset.

    last_end : int
        Exclusive end of the last accepted match (``-1`` before any accept).

    Returns
    -------
    bool
        True when the candidate overlaps the prior span.
    """
    return start < last_end


def find_sigmet_reports(body_text: str) -> list[str]:
    """
    Find FIR, CONVECTIVE, and US domestic WS SIGMET report strings in a bulletin.

    Parameters
    ----------
    body_text : str
        Text after the first WMO abbreviated heading.

    Returns
    -------
    list[str]
        Ordered, non-overlapping report strings.
    """
    normalized = _unglue_sigmet_ahl(body_text)
    spans: list[tuple[int, int, str]] = [
        (match.start(), match.end(), match.group(0).strip())
        for pattern in (TAC_SIGMET, TAC_CONVECTIVE_SIGMET, TAC_US_DOMESTIC_WS_SIGMET)
        for match in pattern.finditer(normalized)
    ]
    spans.sort(key=lambda item: (item[0], item[1]))
    reports: list[str] = []
    last_end = -1
    for start, end, report in spans:
        if _span_overlaps_prior(start, last_end):
            continue
        if report:
            reports.append(report)
            last_end = end
    return reports


__all__ = ["find_sigmet_reports"]
