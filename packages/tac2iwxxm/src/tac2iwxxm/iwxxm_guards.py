"""IWXXM emit guards for AMHS/FTBP-ready outputs.

NNNN is an AFTN/TAC end-of-message signal. It must never be added to IWXXM XML
(OPMET Guidelines / APAC IWXXM FAQs; see docs/dissemination-posture.md).
"""

from __future__ import annotations

import re

# Trailing AFTN terminator after XML, optional whitespace; also a lone NNNN line.
_NNNN_TRAILER = re.compile(
    r"(?:\n|\r\n?|\s)*NNNN(?:\s|\r|\n)*\Z",
    re.MULTILINE,
)
_NNNN_LINE = re.compile(r"(?m)^\s*NNNN\s*$")

NNNN_ON_IWXXM_REFUSED = "AFTN terminator NNNN must not appear on IWXXM XML; use it only on TAC copies"


def iwxxm_has_aftn_nnnn(xml: str) -> bool:
    """
    Return True when ``xml`` carries an AFTN ``NNNN`` terminator.

    Parameters
    ----------
    xml : str
        Candidate IWXXM or COLLECT document text.

    Returns
    -------
    bool
        True when a trailing or standalone ``NNNN`` terminator is present.
    """
    text = xml or ""
    # Both patterns need the literal; the scan is far cheaper than a regex over the document.
    if "NNNN" not in text:
        return False
    if _NNNN_TRAILER.search(text):
        return True
    return _NNNN_LINE.search(text) is not None


def refuse_nnnn_on_iwxxm(xml: str) -> str:
    """
    Return ``xml`` unchanged, or raise when an AFTN ``NNNN`` terminator is present.

    Parameters
    ----------
    xml : str
        IWXXM or COLLECT XML that must stay FTBP-safe.

    Returns
    -------
    str
        The same ``xml`` when no ``NNNN`` terminator is present.

    Raises
    ------
    ValueError
        When ``NNNN`` appears as an AFTN end-of-message on the IWXXM text.
    """
    if iwxxm_has_aftn_nnnn(xml):
        raise ValueError(NNNN_ON_IWXXM_REFUSED)
    return xml


__all__ = [
    "NNNN_ON_IWXXM_REFUSED",
    "iwxxm_has_aftn_nnnn",
    "refuse_nnnn_on_iwxxm",
]
