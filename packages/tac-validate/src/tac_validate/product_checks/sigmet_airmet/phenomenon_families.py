"""The hazards a SIGMET or AIRMET can report, one pattern for each family."""

from __future__ import annotations

import re

# Phenomenon family markers (template+gate - not exhaustive Annex vocab).
# Underscore forms match vendor AirWx/SigWx notations (EV-050 / #959).
SIGMET_FAMILIES: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("TS", re.compile(r"\b(?:OBSC|EMBD|FRQ|SQL)?(?:\s+|_)?TS(?:GR)?\b")),
    ("TURB", re.compile(r"\b(?:SEV|MOD)?(?:\s+|_)?TURB\b")),
    ("ICE", re.compile(r"\b(?:SEV|MOD)?(?:\s+|_)?ICE(?:(?:\s+|_)FZRA)?\b")),
    ("MTW", re.compile(r"\b(?:SEV|MOD)?(?:\s+|_)?MTW\b")),
    ("DS_SS", re.compile(r"\b(?:HVY(?:\s+|_))?(?:DS|SS)\b")),
    ("VA", re.compile(r"\bVA\b")),
    ("TC", re.compile(r"\bTC\b")),
    ("RDOACT", re.compile(r"\bRDOACT(?:\s+|_)CLD\b")),
)
AIRMET_FAMILIES: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("TS", re.compile(r"\b(?:ISOL|OCNL|FRQ)(?:\s+|_)TS(?:GR)?\b")),
    ("ICE", re.compile(r"\b(?:MOD|SEV)?(?:\s+|_)?ICE\b")),
    ("TURB", re.compile(r"\b(?:MOD|SEV)?(?:\s+|_)?TURB\b")),
    ("MTW", re.compile(r"\b(?:MOD|SEV)?(?:\s+|_)?MTW\b")),
    ("MT_OBSC", re.compile(r"\bMT(?:\s+|_)OBSC\b")),
    ("CLD", re.compile(r"\b(?:BKN|OVC)(?:\s+|_)CLD\b")),
    ("CB_TCU", re.compile(r"\b(?:ISOL|OCNL|FRQ)(?:\s+|_)(?:CB|TCU)\b")),
    ("SFC", re.compile(r"\bSFC(?:\s+|_)(?:WIND|VIS)\b")),
)


def count_families(text: str, families: tuple[tuple[str, re.Pattern[str]], ...]) -> list[str]:
    """Return the names of the hazard families that the text mentions.

    Examples
    --------
    >>> count_families('SEV TURB AND SEV ICE', SIGMET_FAMILIES)
    ['TURB', 'ICE']
    """
    found: list[str] = []
    for name, pattern in families:
        if pattern.search(text):
            found.append(name)
    return found
