"""Read a US AIRMET bulletin and its outlook."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.slot_builders.sigmet_airmet.airmet_areas import airmet_area_ir
from tac2iwxxm.slot_builders.sigmet_airmet.patterns import AIR_PHENOMENA
from tac2iwxxm.slot_builders.sigmet_airmet.phenomena import detect_phenomenon
from tac2iwxxm.slot_builders.sigmet_airmet.validity import parse_until_token, parse_valid

_OTLK_VALID = re.compile(
    r"\bOTLK\s+VALID\s+\d{4}[-/]\d{4}Z?",
    re.IGNORECASE,
)


_CONUS_AIRMET = re.compile(
    r"^(?:W[A-Z]{3}\d{2}\s+(?P<wmo_cccc>[A-Z]{4})\s+(?P<wmo_time>\d{6})\s+)?"
    r"(?:(?P<faa_zone>[A-Z]{4})\s+WA\s+(?P<issue>\d{6})\s+)?"
    r"AIRMET\s+(?P<series>[A-Z]+)\s+(?:UPDT|UPDATE)\s+(?P<upd>\d+)\s+"
    r"FOR\s+(?P<for_text>.+?)\s+VALID\s+UNTIL\s+(?P<until>\d{4,6})\s+(?P<body>.*)$",
    re.IGNORECASE | re.DOTALL,
)


_FRZLVL_SECTION = re.compile(r"\bFRZLVL\.\.\.", re.IGNORECASE)
_CONUS_AIR_LEAD = re.compile(r"^AIRMET\s+[A-Z]+\.\.\.", re.IGNORECASE)


def split_airmet_main_and_outlook(body: str) -> tuple[str, str | None]:
    """
    Split a United States AIRMET at its outlook.

    Parameters
    ----------
    body : str
        Text after the heading.

    Returns
    -------
    tuple[str, str | None]
        Text before the outlook, and the outlook or None.

    Examples
    --------
    >>> split_airmet_main_and_outlook("MOD ICE BTN FL100 AND FL200. OTLK VALID 2100-0300Z")
    ('MOD ICE BTN FL100 AND FL200.', 'OTLK VALID 2100-0300Z')
    """
    match = re.search(r"\bOTLK\b", body, flags=re.IGNORECASE)
    if match is None:
        return body, None
    return body[: match.start()].strip(), body[match.start() :].strip()


def split_frzlvl_section(body: str) -> tuple[str, str | None]:
    """
    Split a United States AIRMET at its freezing levels.

    Parameters
    ----------
    body : str
        Text after the heading.

    Returns
    -------
    tuple[str, str | None]
        Text before the freezing levels, and their text or None.

    Examples
    --------
    >>> split_frzlvl_section("MOD ICE BLW FL120.")
    ('MOD ICE BLW FL120.', None)
    """
    match = _FRZLVL_SECTION.search(body)
    if match is None:
        return body, None
    return body[: match.start()].strip(), body[match.start() :].strip()


def _strip_conus_airmet_lead(body: str) -> str:
    """
    Internal helper ``_strip_conus_airmet_lead``.

    Parameters
    ----------
    body : str
        Argument ``body``.

    Returns
    -------
    str
        Return value.
    """
    if not _CONUS_AIR_LEAD.match(body):
        return body
    from_match = re.search(r"\bFROM\b", body, flags=re.IGNORECASE)
    if from_match is not None:
        return body[from_match.start() :].strip()
    bounded = re.search(r"\bBOUNDED BY\b", body, flags=re.IGNORECASE)
    if bounded is not None:
        return body[bounded.start() :].strip()
    mod_match = re.search(r"\bMOD\s+", body, flags=re.IGNORECASE)
    if mod_match is not None:
        return body[mod_match.start() :].strip()
    return body


def _phenomenon_from_conus_for_text(for_text: str) -> str:
    """
    Internal helper ``_phenomenon_from_conus_for_text``.

    Parameters
    ----------
    for_text : str
        Argument ``for_text``.

    Returns
    -------
    str
        Return value.
    """
    upper = for_text.upper()
    if "ICE" in upper:
        return "MOD_ICE"
    if "TURB" in upper:
        return "MOD_TURB"
    if "IFR" in upper or "VIS" in upper:
        return "SFC_VIS"
    if "MTN" in upper and "OBSC" in upper:
        return "MT_OBSC"
    # CONUS FOR-text may omit a catalog token; keep a stable default for that path only.
    return detect_phenomenon(for_text, AIR_PHENOMENA) or "TS"


def parse_conus_airmet_heading(text: str) -> dict[str, Any] | None:
    """
    Read the heading of a United States AIRMET.

    Parameters
    ----------
    text : str
        Text of the report.

    Returns
    -------
    dict[str, Any] | None
        Values of the heading, or None when it has another form.

    Examples
    --------
    >>> parse_conus_airmet_heading("AIRMET 1 VALID 151520/151800")
    """
    match = _CONUS_AIRMET.match(text)
    if match is None:
        return None
    until_day, until_hour, until_minute = parse_until_token(match.group("until"))
    issue_day, issue_hour, issue_minute = until_day, until_hour, until_minute
    if match.group("issue"):
        issue_day, issue_hour, issue_minute = parse_valid(match.group("issue"))
    elif match.group("wmo_time"):
        issue_day, issue_hour, issue_minute = parse_valid(match.group("wmo_time"))
    fir = (match.group("faa_zone") or match.group("wmo_cccc") or "KKCI").upper()
    mwo = (match.group("wmo_cccc") or "KKCI").upper()
    full_body = match.group("body").strip()
    body = _strip_conus_airmet_lead(full_body)
    return {
        "fir": fir,
        "mwo": mwo,
        "sequence": int(match.group("upd")),
        "valid_from_day": issue_day,
        "valid_from_hour": issue_hour,
        "valid_from_minute": issue_minute,
        "valid_to_day": until_day,
        "valid_to_hour": until_hour,
        "valid_to_minute": until_minute,
        "phenomenon": _phenomenon_from_conus_for_text(match.group("for_text")),
        "fir_name": fir,
        "conus_update": int(match.group("upd")),
        "conus_for_text": match.group("for_text").strip(),
        "header_style": "conus_updt",
        "body": body,
        "left_out": [match.group("series").upper(), full_body[: len(full_body) - len(body)].strip()],
    }


def parse_airmet_outlook(outlook_text: str, *, default_phenomenon: str) -> dict[str, Any]:
    """
    Read the area of an outlook, which IWXXM has no place for.

    Parameters
    ----------
    outlook_text : str
        Text of the outlook.
    default_phenomenon : str
        Hazard of the AIRMET.

    Returns
    -------
    dict[str, Any]
        Values read from the area.

    Examples
    --------
    >>> parse_airmet_outlook("OTLK VALID 2100-0300Z MOD ICE BLW FL120", default_phenomenon="MOD_ICE")["top_fl"]
    120
    """
    match = _OTLK_VALID.search(outlook_text)
    if match is None:
        raise ValueError("unable to parse AIRMET outlook valid period")
    tail = outlook_text[match.end() :].strip()
    if tail.startswith("..."):
        tail = tail[3:].strip()
    return airmet_area_ir(tail, default_phenomenon=default_phenomenon)


__all__ = [
    "parse_airmet_outlook",
    "parse_conus_airmet_heading",
    "split_airmet_main_and_outlook",
    "split_frzlvl_section",
]
