"""Find the report in the text and clean its letters."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.unread_text import READ, TacReader

_OBS_KEYWORD = re.compile(r"(?<![A-Za-z])(?:LWIS|SAWR|METAR|SPECI)\b", re.IGNORECASE)


_OTHER_PRODUCT = re.compile(
    r"(?im)^[ \t]*(?:TAF\b|(?:[A-Za-z]{4}[ \t]+)?(?:SIGMET|AIRMET)\b|VONA\b|"
    r"VA[ \t]+ADVISORY\b|TC[ \t]+ADVISORY\b|SWX[ \t]+ADVISORY\b)"
)


_REPORT_START = re.compile(r"\b(?:LWIS|SAWR|METAR|SPECI)\s+(?:COR\s+)?[A-Z][A-Z0-9]{3}\s+\d{6}Z\b")


_REPORT = re.compile(
    r"^(?P<rtype>LWIS|SAWR|METAR|SPECI)\s+(?:(?P<cor_pre>COR)\s+)?(?P<station>[A-Z][A-Z0-9]{3})\s+"
    r"(?P<ddhhmm>\d{6})Z\b(?P<body>.*)$",
    re.DOTALL,
)


# A report ends at ``=``. When that is missing, the next report heading ends it.
_REPORT_END = re.compile(r"=|\b(?:LWIS|SAWR|METAR|SPECI|TAF)\s+(?:(?:COR|AMD)\s+)?[A-Z][A-Z0-9]{3}\s+\d{6}Z")


_BARE_OBS = re.compile(r"(?:COR\s+)?[A-Z][A-Z0-9]{3}\s+\d{6}Z\b")


# ICAO RMK plus national RMKS marker alias (CMO / Caribbean practice).
_RMK = re.compile(r"\bRMKS?\b")


def fold_observation_case(tac: str) -> str:
    """
    Uppercase each METAR, SPECI, LWIS, or SAWR span.

    A span runs from the keyword through the next ``=``, or stops before a
    following TAF, SIGMET, AIRMET, or advisory. Those other products stay as
    written.

    Parameters
    ----------
    tac : str
        TAC text that may mix an observation with another product.

    Returns
    -------
    str
        Text with observation spans in capitals.
    """
    if not tac:
        return tac
    parts: list[str] = []
    cursor = 0
    for match in _OBS_KEYWORD.finditer(tac):
        start = match.start()
        rest_from = match.end()
        end = len(tac)
        equals_at = tac.find("=", rest_from)
        if equals_at != -1:
            end = equals_at + 1
        other = _OTHER_PRODUCT.search(tac, rest_from)
        if other is not None and other.start() < end:
            end = other.start()
        next_obs = _OBS_KEYWORD.search(tac, rest_from)
        if next_obs is not None and next_obs.start() < end:
            end = next_obs.start()
        parts.append(tac[cursor:start])
        parts.append(tac[start:end].upper())
        cursor = end
    parts.append(tac[cursor:])
    return "".join(parts)


def find_report(text: str, product: str) -> tuple[re.Match[str], str]:
    """
    Find the first report and split it from the text that follows it.

    Parameters
    ----------
    text : str
        TAC text in capitals.
    product : str
        Expected ``METAR`` or ``SPECI``. A report with no keyword gets this one.

    Returns
    -------
    tuple[re.Match[str], str]
        The header and body of the report, and the text after it.

    Raises
    ------
    ValueError
        When there is no report.
    """
    found = _REPORT_START.search(text)
    if found is None and product in {"METAR", "SPECI"} and _BARE_OBS.match(text):
        # Does not silent-swap when an explicit opposite keyword is present (F20).
        text = f"{product} {text}"
        found = _REPORT_START.search(text)
    if found is None:
        raise ValueError("no METAR/SPECI report found in TAC")
    end = _REPORT_END.search(text, found.end())
    stop = len(text) if end is None else end.start()
    match = _REPORT.match(" ".join(text[found.start() : stop].split()))
    if match is None:
        raise ValueError(f"unable to parse METAR/SPECI report: {text[found.start() : stop]!r}")
    return match, text[stop:]


def remark_marker(body: str) -> str:
    """
    Return the word that starts the remarks.

    Parameters
    ----------
    body : str
        Text after the report header.

    Returns
    -------
    str
        ``RMK`` or ``RMKS`` as written, or text that no report holds.
    """
    marker = _RMK.search(body)
    return marker.group() if marker is not None else READ


def product_matches_report_type(product: str, rtype: str) -> bool:
    """
    Say if a report type belongs to a product.

    Parameters
    ----------
    product : str
        Product that the caller asks for.
    rtype : str
        First word of the report.

    Returns
    -------
    bool
        True when they agree. A METAR or SPECI may start with ``LWIS`` or ``SAWR``.

    Examples
    --------
    >>> product_matches_report_type("METAR", "LWIS"), product_matches_report_type("METAR", "SPECI")
    (True, False)
    """
    product_u = product.upper()
    rtype_u = rtype.upper()
    if product_u == rtype_u:
        return True
    # API product METAR/SPECI accepts MANOBS LWIS/SAWR TAC leads (#1039).
    return bool(product_u in {"METAR", "SPECI"} and rtype_u in {"LWIS", "SAWR"})


def note_unread(ir: dict[str, Any], text: str | TacReader) -> None:
    """
    Keep text that is not in the IWXXM, for the warning that quotes it.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed report that receives ``unread_lines``.
    text : str | TacReader
        Text of which nothing was read, or a reader that knows what was read.
    """
    reader = TacReader(text) if isinstance(text, str) else text
    lines = [{"label": "", "text": run} for run in reader.unread() if run]
    if lines:
        ir.setdefault("unread_lines", []).extend(lines)


__all__ = ["find_report", "fold_observation_case", "note_unread", "product_matches_report_type", "remark_marker"]
