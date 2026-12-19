"""Bulletin heading builder and checker (FR-096) [Corpus: dissemination-posture §Key Findings 8].

Builds the WMO abbreviated heading ``T1T2A1A2ii CCCC YYGGgg [BBB]`` (WMO-No. 386,
Manual on the GTS, Attachment II-5) for a TAC bulletin and its IWXXM twin.
The IWXXM ``T1T2`` mapping (SA→LA, SP→LP, FT→LT, FC→LC) and the BBB rule come
from ``tac2iwxxm`` so convert and dissemination share one rule set.

Rules:

- ``T1T2``: METAR ``SA``, SPECI ``SP``, TAF ``FT`` when validity is 12 hours or
  more, else ``FC``.
- ``A1A2`` and ``ii`` come only from the station default TTAAii. No country
  code is guessed; without a default they are listed as missing.
- ``CCCC`` comes from the station default, else the report station.
- ``YYGGgg`` comes from the first report's ``DDHHMMZ`` group.
- ``BBB`` is not set automatically.
"""

from __future__ import annotations

import re
import string
from collections.abc import Sequence
from typing import Final, cast

from tac2iwxxm import AhlParts, BulletinSplitError, bbb_to_report_status, format_ahl, map_t1t2

from .dissemination_prep_heading_types import DefaultsLike, ReportLike

FIELDS: Final[tuple[str, ...]] = ("t1t2", "a1a2", "ii", "cccc", "yygggg")

_REPORT_HEAD = re.compile(
    r"^\s*(?:(?:METAR|SPECI|TAF)\s+)?(?:(?:COR|AMD)\s+)*(?P<station>[A-Z][A-Z0-9]{3})\s+(?P<time>[0-9]{6})Z\b",
    re.ASCII,
)
_STATION_ONLY = re.compile(
    r"^\s*(?:(?:METAR|SPECI|TAF)\s+)?(?:(?:COR|AMD)\s+)*(?P<station>[A-Z][A-Z0-9]{3})\b", re.ASCII
)
_VALIDITY = re.compile(r"\b(?P<d1>[0-9]{2})(?P<h1>[0-9]{2})/(?P<d2>[0-9]{2})(?P<h2>[0-9]{2})\b", re.ASCII)
_PRODUCT_WORD = re.compile(r"^\s*(?P<product>METAR|SPECI|TAF)\b", re.ASCII)
_TAC_T1T2: Final[dict[str, str]] = {"METAR": "SA", "SPECI": "SP"}
_ASCII_UPPER: Final[dict[int, int]] = str.maketrans(string.ascii_lowercase, string.ascii_uppercase)
_MAX_DAY: Final[int] = 31
_MAX_HOUR: Final[int] = 24
BAD_VALIDITY: Final[str] = "The TAF validity period is not valid. Use DDHH/DDHH with day 01 to 31 and hour 00 to 24."


def ascii_upper(text: str) -> str:
    """Upper-case only ASCII letters, so ligatures and dotless i never become ASCII.

    Parameters
    ----------
    text : str
        Any text.

    Returns
    -------
    str
        Text with ``a-z`` changed to ``A-Z``.
    """
    return text.translate(_ASCII_UPPER)


def report_problem(product: str, tac: str) -> str | None:
    """Return why a report cannot get a heading, or ``None``.

    Parameters
    ----------
    product : str
        Product the caller chose.
    tac : str
        Report text.

    Returns
    -------
    str | None
        Error text when the text names another product, or the TAF
        validity group is not valid.
    """
    match = _PRODUCT_WORD.match(ascii_upper(tac))
    if match is not None and match.group("product") != product:
        return f"The report text is a {match.group('product')} but the product is {product}."
    parts = _validity(tac) if product == "TAF" else None
    if parts is not None and not _validity_ok(parts):
        return BAD_VALIDITY
    return None


def report_station(tac: str) -> str | None:
    """Return the station of a report, or ``None``.

    Parameters
    ----------
    tac : str
        Report text.

    Returns
    -------
    str | None
        Upper-case ICAO.
    """
    match = _STATION_ONLY.match(ascii_upper(tac))
    return None if match is None else match.group("station")


def report_time(tac: str) -> str | None:
    """Return the ``DDHHMM`` of the report's ``DDHHMMZ`` group.

    Parameters
    ----------
    tac : str
        Report text.

    Returns
    -------
    str | None
        Six digits, or ``None`` when absent or not a real day, hour and minute.
    """
    match = _REPORT_HEAD.match(ascii_upper(tac))
    if match is None or _time_error(match.group("time")) is not None:
        return None
    return match.group("time")


def _validity(tac: str) -> tuple[int, int, int, int] | None:
    """Return day, hour, day, hour of the first ``DDHH/DDHH`` group, or ``None``.

    Parameters
    ----------
    tac : str
        TAF text.

    Returns
    -------
    tuple[int, int, int, int] | None
        Start day, start hour, end day, end hour.
    """
    match = _VALIDITY.search(tac)
    if match is None:
        return None
    d1, h1, d2, h2 = (int(match.group(k)) for k in ("d1", "h1", "d2", "h2"))
    return d1, h1, d2, h2


def _validity_ok(parts: tuple[int, int, int, int]) -> bool:
    """Return ``True`` when both days are 01 to 31 and both hours 00 to 24.

    Parameters
    ----------
    parts : tuple[int, int, int, int]
        Start day, start hour, end day, end hour.

    Returns
    -------
    bool
        Whether the group is a real period.
    """
    d1, h1, d2, h2 = parts
    return all(1 <= day <= _MAX_DAY for day in (d1, d2)) and max(h1, h2) <= _MAX_HOUR


def taf_validity_hours(tac: str) -> int | None:
    """Return the TAF validity length in hours from its ``DDHH/DDHH`` group.

    A lower end day than start day means the period crosses a month end; the
    end day is then counted from day 0 of the new month.

    Parameters
    ----------
    tac : str
        TAF text.

    Returns
    -------
    int | None
        Hours, or ``None`` when there is no valid validity group.
    """
    parts = _validity(tac)
    if parts is None or not _validity_ok(parts):
        return None
    d1, h1, d2, h2 = parts
    days = d2 - d1 if d2 >= d1 else d2
    return days * 24 + h2 - h1


def tac_t1t2(product: str, tac: str) -> str | None:
    """Return the TAC data type for a report (WMO-386 Table A).

    Parameters
    ----------
    product : str
        ``METAR``, ``SPECI`` or ``TAF``.
    tac : str
        Report text (TAF validity decides FT or FC).

    Returns
    -------
    str | None
        ``SA``, ``SP``, ``FT`` or ``FC``; ``None`` for a TAF without validity.
    """
    if product in _TAC_T1T2:
        return _TAC_T1T2[product]
    hours = taf_validity_hours(tac)
    if hours is None:
        return None
    return "FT" if hours >= 12 else "FC"


def iwxxm_t1t2(t1t2: str | None) -> str | None:
    """Map a TAC data type to its IWXXM (L-series) data type.

    Parameters
    ----------
    t1t2 : str | None
        TAC ``T1T2``.

    Returns
    -------
    str | None
        IWXXM ``T1T2``, or ``None`` when unknown.
    """
    if t1t2 is None:
        return None
    try:
        return str(map_t1t2(t1t2))
    except ValueError:
        return None


def _line(t1t2: str, values: dict[str, str | None]) -> str | None:
    """Format a complete heading, or ``None`` when a part is missing or bad.

    Parameters
    ----------
    t1t2 : str
        Data type to put first (TAC or IWXXM).
    values : dict[str, str | None]
        Heading parts by field name.

    Returns
    -------
    str | None
        Heading line.
    """
    parts = [values.get(name) for name in ("a1a2", "ii", "cccc", "yygggg")]
    if any(part is None for part in parts):
        return None
    aa, ii, cccc, yygggg = cast("list[str]", parts)
    ahl = AhlParts(
        ahl="",
        tt=t1t2,
        aa=aa,
        ii=ii,
        cccc=cccc,
        yygggg=yygggg,
        bbb=values.get("bbb"),
        iwxxm_tt=t1t2,
        report_status="NORMAL",
    )
    try:
        return str(format_ahl(ahl))
    except BulletinSplitError:
        return None


def _default_ttaaii(product: str, defaults: DefaultsLike | None) -> str | None:
    """Pick the station default TTAAii for a product.

    Parameters
    ----------
    product : str
        Report product.
    defaults : DefaultsLike | None
        Station defaults row.

    Returns
    -------
    str | None
        TTAAii, or ``None``.
    """
    if defaults is None:
        return None
    return defaults.taf_ttaaii if product == "TAF" else defaults.metar_ttaaii


def build_heading(
    reports: Sequence[ReportLike],
    *,
    station: str | None,
    defaults: DefaultsLike | None,
) -> dict[str, object]:
    """Build heading parts for a bulletin from its first report.

    Parameters
    ----------
    reports : Sequence[ReportLike]
        Reports, first one decides.
    station : str | None
        Station (override, else the first report's station).
    defaults : DefaultsLike | None
        Caller's defaults for ``station``.

    Returns
    -------
    dict[str, object]
        Heading builder response body.
    """
    first = reports[0]
    ttaaii = _default_ttaaii(first.product, defaults)
    values: dict[str, str | None] = {
        "t1t2": tac_t1t2(first.product, first.tac),
        "a1a2": ttaaii[2:4] if ttaaii else None,
        "ii": ttaaii[4:6] if ttaaii else None,
        "cccc": (defaults.cccc if defaults is not None else None) or station,
        "yygggg": report_time(first.tac),
        "bbb": None,
    }
    tt = values["t1t2"]
    lt = iwxxm_t1t2(tt)
    return {
        "station": station,
        **values,
        "iwxxm_t1t2": lt,
        "auto": [name for name in FIELDS if values[name] is not None],
        "missing": [name for name in FIELDS if values[name] is None],
        "heading_tac": None if tt is None else _line(tt, values),
        "heading_iwxxm": None if lt is None else _line(lt, values),
    }


def _norm(value: str | None) -> str | None:
    """Trim and upper-case an optional field; empty becomes ``None``.

    Parameters
    ----------
    value : str | None
        Field text.

    Returns
    -------
    str | None
        Normalised text.
    """
    if value is None:
        return None
    text = value.strip()
    return (text.upper() if text.isascii() else text) or None


def _time_error(value: str) -> str | None:
    """Check a ``YYGGgg`` group.

    Parameters
    ----------
    value : str
        Six characters expected.

    Returns
    -------
    str | None
        Error text, or ``None`` when valid.
    """
    if not re.fullmatch(r"[0-9]{6}", value):
        return "Use six digits: day, hour, minute."
    day, hour, minute = int(value[:2]), int(value[2:4]), int(value[4:])
    if not 1 <= day <= 31:
        return "Day must be 01 to 31."
    if hour > 23:
        return "Hour must be 00 to 23."
    if minute > 59:
        return "Minute must be 00 to 59."
    return None


def _bbb_error(value: str) -> str | None:
    """Check a BBB indicator with the shared ``tac2iwxxm`` rule.

    Parameters
    ----------
    value : str
        Candidate BBB.

    Returns
    -------
    str | None
        Error text, or ``None`` when valid.
    """
    try:
        bbb_to_report_status(value)
    except BulletinSplitError:
        return "Use RR, CC or AA then a letter A to X, such as CCA."
    return None


def _field_error(name: str, value: str) -> str | None:
    """Check one present heading field.

    Parameters
    ----------
    name : str
        Field name.
    value : str
        Normalised value.

    Returns
    -------
    str | None
        Error text, or ``None`` when valid.
    """
    if name == "t1t2":
        ok = re.fullmatch(r"[A-Z]{2}", value) is not None and iwxxm_t1t2(value) is not None
        return None if ok else "Use a TAC data type such as SA, SP, FT or FC."
    if name == "a1a2":
        return None if re.fullmatch(r"[A-Z]{2}", value) else "Use two letters."
    if name == "ii":
        ok = re.fullmatch(r"[0-9]{2}", value) is not None and value != "00"
        return None if ok else "Use 01 to 99."
    if name == "cccc":
        return None if re.fullmatch(r"[A-Z]{4}", value) else "Use four letters."
    if name == "yygggg":
        return _time_error(value)
    return _bbb_error(value)


def check_heading(fields: dict[str, str | None]) -> dict[str, object]:
    """Check heading fields and return per-field errors.

    Parameters
    ----------
    fields : dict[str, str | None]
        ``t1t2``, ``a1a2``, ``ii``, ``cccc``, ``yygggg`` and ``bbb``.

    Returns
    -------
    dict[str, object]
        ``valid``, ``errors`` (field → text), the normalised ``fields`` and
        both heading lines when valid.
    """
    values = {name: _norm(fields.get(name)) for name in (*FIELDS, "bbb")}
    errors: dict[str, str] = {}
    for name, value in values.items():
        if value is None:
            if name != "bbb":
                errors[name] = "Fill in this field."
            continue
        problem = _field_error(name, value)
        if problem is not None:
            errors[name] = problem
    valid = not errors
    tt = values["t1t2"] if valid else None
    lt = iwxxm_t1t2(tt)
    return {
        "valid": valid,
        "errors": errors,
        "fields": values,
        "iwxxm_t1t2": lt,
        "heading_tac": None if tt is None else _line(tt, values),
        "heading_iwxxm": None if lt is None else _line(lt, values),
    }


__all__ = [
    "BAD_VALIDITY",
    "FIELDS",
    "ascii_upper",
    "build_heading",
    "check_heading",
    "iwxxm_t1t2",
    "report_problem",
    "report_station",
    "report_time",
    "tac_t1t2",
    "taf_validity_hours",
]
