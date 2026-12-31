"""Read and write the abbreviated heading line (AHL) of a bulletin."""

from __future__ import annotations

import re
from typing import Literal

from tac2iwxxm.bulletin.errors import BulletinSplitError
from tac2iwxxm.models import AhlParts

AHL_LINE = re.compile(
    r"^(?P<tt>[A-Z]{2})(?P<aa>[A-Z]{2})(?P<ii>\d{2})\s+"
    r"(?P<cccc>[A-Z]{4})\s+(?P<yygggg>\d{6})"
    r"(?:\s+(?P<bbb>[A-Z]{1,3}))?\s*$"
)


ReportStatus = Literal["NORMAL", "AMENDMENT", "CORRECTION"]


_TAC_TO_IWXXM: dict[str, str] = {
    "SA": "LA",
    "SP": "LP",
    "FC": "LC",
    "FT": "LT",
    "FK": "LK",
    "FN": "LN",
    "FV": "LU",
    "WA": "LW",
    "WS": "LS",
    "WC": "LY",
    "WV": "LV",
    "WM": "LM",  # VONA (F32 / G-VONA-4)
}


_BBB_VALID = re.compile(r"^(?:AA|CC|RR)[A-X]$")


def map_t1t2(tac_tt: str) -> str:
    """
    Map a TAC ``T1T2`` designator to the IWXXM (L*) designator.

    Parameters
    ----------
    tac_tt : str
        Two-letter TAC data type designator (e.g. ``SA``, ``FN``).

    Returns
    -------
    str
        IWXXM ``T1T2`` (e.g. ``LA``, ``LN``).

    Raises
    ------
    ValueError
        When ``tac_tt`` is not in the EV-029 aviation map.
    """
    key = tac_tt.strip().upper()
    try:
        return _TAC_TO_IWXXM[key]
    except KeyError as exc:
        raise ValueError(f"unsupported TAC T1T2 for IWXXM map: {tac_tt!r}") from exc


def bbb_to_report_status(bbb: str | None) -> ReportStatus:
    """
    Map optional BBB to IWXXM ``reportStatus``.

    Parameters
    ----------
    bbb : str | None
        BBB indicator (``AAx`` / ``CCx`` / ``RRx`` with x ∈ A…X), or ``None``.

    Returns
    -------
    ReportStatus
        ``NORMAL``, ``AMENDMENT``, or ``CORRECTION``.

    Raises
    ------
    BulletinSplitError
        When ``bbb`` is present but not an accepted prefix family.
    """
    if bbb is None or bbb == "":
        return "NORMAL"
    token = bbb.strip().upper()
    if not _BBB_VALID.match(token):
        raise BulletinSplitError(
            "invalid_bbb",
            f"invalid WMO AHL BBB (expected AA/CC/RR + A…X): {bbb!r}",
        )
    if token.startswith("AA"):
        return "AMENDMENT"
    if token.startswith("CC"):
        return "CORRECTION"
    return "NORMAL"


def parse_ahl(line_or_text: str) -> AhlParts:
    """
    Parse a WMO abbreviated heading line (first matching line).

    Parameters
    ----------
    line_or_text : str
        A single AHL line, or text whose first non-empty line is the AHL.

    Returns
    -------
    AhlParts
        Parsed fields plus derived ``iwxxm_tt`` and ``report_status``.

    Raises
    ------
    BulletinSplitError
        When the heading cannot be parsed, ``T1T2`` is unknown, or BBB is invalid.
    """
    raw = line_or_text.strip()
    if not raw:
        raise BulletinSplitError("bulletin_split_failed", "Empty AHL input")
    first = raw.splitlines()[0].strip()
    match = AHL_LINE.match(first)
    if match is None:
        raise BulletinSplitError(
            "bulletin_split_failed",
            f"Cannot parse WMO AHL header: {first!r}",
        )
    groups = match.groupdict()
    tt = groups["tt"]
    if tt not in _TAC_TO_IWXXM:
        raise BulletinSplitError(
            "bulletin_split_failed",
            f"Unsupported TAC T1T2 in AHL: {tt!r}",
        )
    bbb_raw = groups.get("bbb")
    bbb: str | None
    if bbb_raw:
        bbb = bbb_raw.upper()
        # Validate via reportStatus map (rejects Y/Z third letter and non-families)
        status = bbb_to_report_status(bbb)
    else:
        bbb = None
        status = "NORMAL"
    iwxxm_tt = _TAC_TO_IWXXM[tt]
    return AhlParts(
        ahl=first,
        tt=tt,
        aa=groups["aa"],
        ii=groups["ii"],
        cccc=groups["cccc"],
        yygggg=groups["yygggg"],
        bbb=bbb,
        iwxxm_tt=iwxxm_tt,
        report_status=status,
    )


def format_ahl(parts: AhlParts) -> str:
    """
    Format ``AhlParts`` as a single WMO AHL line (TAC ``T1T2``).

    Parameters
    ----------
    parts : AhlParts
        Parsed or constructed AHL parts.

    Returns
    -------
    str
        ``T1T2A1A2ii CCCC YYGGgg [BBB]``.

    Raises
    ------
    BulletinSplitError
        When BBB is present but invalid.
    """
    tt = parts.tt.strip().upper()
    aa = parts.aa.strip().upper()
    ii = parts.ii.strip()
    cccc = parts.cccc.strip().upper()
    yygggg = parts.yygggg.strip()
    if not re.fullmatch(r"[A-Z]{2}", tt):
        raise BulletinSplitError("bulletin_split_failed", f"invalid AHL tt: {parts.tt!r}")
    if not re.fullmatch(r"[A-Z]{2}", aa):
        raise BulletinSplitError("bulletin_split_failed", f"invalid AHL aa: {parts.aa!r}")
    if not re.fullmatch(r"\d{2}", ii):
        raise BulletinSplitError("bulletin_split_failed", f"invalid AHL ii: {parts.ii!r}")
    if not re.fullmatch(r"[A-Z]{4}", cccc):
        raise BulletinSplitError("bulletin_split_failed", f"invalid AHL cccc: {parts.cccc!r}")
    if not re.fullmatch(r"\d{6}", yygggg):
        raise BulletinSplitError("bulletin_split_failed", f"invalid AHL yygggg: {parts.yygggg!r}")
    line = f"{tt}{aa}{ii} {cccc} {yygggg}"
    if parts.bbb:
        bbb_u = parts.bbb.strip().upper()
        bbb_to_report_status(bbb_u)  # validate
        line = f"{line} {bbb_u}"
    return line


def text_has_ahl(text: str) -> bool:
    """
    Return True when the first non-empty line looks like a WMO AHL heading.

    Parameters
    ----------
    text : str
        Bulletin or TAC paste.

    Returns
    -------
    bool
        True when an AHL-shaped line is present before any body text.
    """
    for line in text.splitlines():
        stripped = line.strip()
        if not stripped:
            continue
        return AHL_LINE.match(stripped.upper()) is not None
    return False


__all__ = ["AHL_LINE", "bbb_to_report_status", "format_ahl", "map_t1t2", "parse_ahl", "text_has_ahl"]
