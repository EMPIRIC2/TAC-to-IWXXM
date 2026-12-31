"""Read the number, the region and the heading lines."""

from __future__ import annotations

import re

_BODY_FIR = re.compile(r"\b(?P<fir>[A-Z]{4})\b(?=\s+\S+\s+FIR\b)", re.IGNORECASE)


# US product identifier in front of the report, on its own line or not.
_AWIPS_ID = re.compile(r"^\s*WST[A-Z0-9]{3}\s+(?=[A-Z]{4}\s+SIGMET\b)", re.IGNORECASE)


_SIGA0_LINE = re.compile(r"^SIGA0[A-Z0-9]*\s*$", re.IGNORECASE)


def normalize_text(tac: str) -> str:
    r"""
    Join the lines of a report and remove its end sign.

    Parameters
    ----------
    tac : str
        Text of the report.

    Returns
    -------
    str
        Text on one line.

    Examples
    --------
    >>> normalize_text("SEV TURB\n FCST =")
    'SEV TURB FCST'
    """
    lines = [ln.strip() for ln in tac.strip().rstrip("=").splitlines() if ln.strip()]
    return " ".join(lines)


def parse_sequence_token(raw: str) -> tuple[int, str]:
    """
    Read a sequence number, with or without letters.

    Parameters
    ----------
    raw : str
        Sequence such as ``3``, ``A3`` or ``ALPHA 3``.

    Returns
    -------
    tuple[int, str]
        Number, and the text in capitals.

    Examples
    --------
    >>> parse_sequence_token("alpha 3")
    (3, 'ALPHA 3')
    """
    token = " ".join(raw.upper().split())
    phonetic = re.fullmatch(r"([A-Z]+)\s+(\d+)", token)
    if phonetic is not None:
        return int(phonetic.group(2)), token
    lettered = re.fullmatch(r"([A-Z])(\d+)", token)
    if lettered is not None:
        return int(lettered.group(2)), token
    numeric = re.fullmatch(r"(\d+)", token)
    if numeric is not None:
        return int(numeric.group(1)), token
    raise ValueError(f"unable to parse SIGMET/AIRMET sequence: {raw!r}")


def strip_siga0_heading(text: str) -> str:
    r"""
    Remove the lines that only route a United States SIGMET.

    Parameters
    ----------
    text : str
        Text of the report.

    Returns
    -------
    str
        Text without those lines.

    Examples
    --------
    >>> strip_siga0_heading("SIGA0E\nKZWY SIGMET ALPHA 1")
    'KZWY SIGMET ALPHA 1'
    """
    lines = [ln for ln in text.splitlines() if not _SIGA0_LINE.match(ln.strip())]
    return _AWIPS_ID.sub("", "\n".join(lines))


def sigmet_region_indicator(match: re.Match[str], body: str) -> str:
    """
    Return the flight information region indicator for a SIGMET header.

    Parameters
    ----------
    match : re.Match[str]
        Header match. The leading indicator may be absent.

    body : str
        SIGMET body after the watch-office hyphen.

    Returns
    -------
    str
        Leading indicator, else the four-letter token before ``FIR``, else the watch office.
    """
    raw = match.group("fir")
    if raw:
        return raw.upper()
    named = _BODY_FIR.search(body.upper())
    if named is not None:
        return named.group("fir")
    return match.group("mwo").upper()


__all__ = ["normalize_text", "parse_sequence_token", "sigmet_region_indicator", "strip_siga0_heading"]
