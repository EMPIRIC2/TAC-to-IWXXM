"""Decide when a failed conversion gets a placeholder report, and write its identity elements."""

from __future__ import annotations

import re
from calendar import monthrange
from datetime import date
from xml.sax.saxutils import escape

from metar_shared.tac_calendar import next_month, previous_month
from tac2iwxxm.time_anchor import bulletin_day

NIL_MISSING = "http://codes.wmo.int/common/nil/missing"

UNRELIABLE_TAC = re.compile(pattern=r"\bINVALID\b", flags=re.IGNORECASE)

_PRODUCT_LEAD = {
    "METAR": re.compile(pattern=r"^\s*METAR\b", flags=re.IGNORECASE),
    "SPECI": re.compile(pattern=r"^\s*SPECI\b", flags=re.IGNORECASE),
    "TAF": re.compile(pattern=r"^\s*TAF\b", flags=re.IGNORECASE),
    "SIGMET": re.compile(pattern=r"^\s*(?:[A-Z]{4}\s+)?SIGMET\b", flags=re.IGNORECASE | re.MULTILINE),
    "AIRMET": re.compile(pattern=r"^\s*(?:[A-Z]{4}\s+)?AIRMET\b", flags=re.IGNORECASE | re.MULTILINE),
    "VAA": re.compile(pattern=r"VA\s+ADVISORY\b", flags=re.IGNORECASE),
    "TCA": re.compile(pattern=r"TC\s+ADVISORY\b", flags=re.IGNORECASE),
    "SWXA": re.compile(pattern=r"SWX\s+ADVISORY\b", flags=re.IGNORECASE),
    "VONA": re.compile(pattern=r"(?m)^\s*VONA\b", flags=re.IGNORECASE),
}

IWXXM_NAMESPACES = {
    "2025-2": "http://icao.int/iwxxm/2025-2",
    "2023-1": "http://icao.int/iwxxm/2023-1",
}

REPORT_ELEMENTS = {
    "METAR": "METAR",
    "SPECI": "SPECI",
    "TAF": "TAF",
    "SIGMET": "SIGMET",
    "AIRMET": "AIRMET",
    "VAA": "VolcanicAshAdvisory",
    "TCA": "TropicalCycloneAdvisory",
    "SWXA": "SpaceWeatherAdvisory",
    "VONA": "VolcanoObservatoryNoticeForAviation",
}

_VALID_6 = re.compile(r"\b(\d{2})(\d{2})(\d{2})/(\d{2})(\d{2})(\d{2})\b")

_VALID_4 = re.compile(r"\b(\d{2})(\d{2})/(\d{2})(\d{2})\b")

# The value must be on the line of its label: an empty line must not take the next one.
_ADVISORY_CENTRE = {
    label: re.compile(pattern=rf"^{label}:[ \t]*(\S.*?)\s*$", flags=re.MULTILINE)
    for label in ("VAAC", "TCAC", "SWXC", "SVO")
}


def should_quarantine(tac: str, product: str) -> bool:
    """
    Return whether a failed conversion gets a placeholder report instead of an error.

    Parameters
    ----------
    tac : str
        Original TAC text.

    product : str
        Upper-case product code, such as ``TAF``.

    Returns
    -------
    bool
        True when the TAC is marked INVALID or has the opening words of the product.

    Examples
    --------
    >>> should_quarantine(tac="TAF YUDO 151700Z NONSENSE", product="TAF")
    True
    >>> should_quarantine(tac="HELLO", product="TAF")
    False
    """
    if UNRELIABLE_TAC.search(tac):
        return True
    lead = _PRODUCT_LEAD.get(product)
    return lead is not None and lead.search(tac) is not None


def content_bounds(tac: str) -> tuple[int, int]:
    """
    Return where the report starts and ends inside the blank space around it.

    Parameters
    ----------
    tac : str
        Original TAC text.

    Returns
    -------
    tuple[int, int]
        Start and end position. Blank text counts as a whole.

    Examples
    --------
    >>> content_bounds(tac="  METAR  ")
    (2, 7)
    """
    if not tac.strip():
        return 0, len(tac)
    return len(tac) - len(tac.lstrip()), len(tac.rstrip())


def _nearest_date(day: int, near: date) -> date:
    """
    Return the date closest to ``near`` that falls on a day of the month.

    Parameters
    ----------
    day : int
        Day of the month from the TAC.

    near : date
        Date of the bulletin or of the conversion.

    Returns
    -------
    date
        Date in the same, previous or next month.

    Raises
    ------
    ValueError
        If none of the three months has that day.
    """
    months = [
        previous_month(year=near.year, month=near.month),
        (near.year, near.month),
        next_month(year=near.year, month=near.month),
    ]
    dates = [date(year=y, month=m, day=day) for y, m in months if 1 <= day <= monthrange(year=y, month=m)[1]]
    return min(dates, key=lambda candidate: abs(candidate - near))


def valid_period_xml(tac: str, now: str) -> str:
    """
    Build a valid-period element from a TAC validity group.

    Parameters
    ----------
    tac : str
        Original TAC text.

    now : str
        Time of conversion ``YYYY-MM-DDTHH:MM:SSZ``, used when there is no bulletin date.

    Returns
    -------
    str
        A ``validPeriod`` element, nil when the TAC has no validity group or its days do not exist.

    Examples
    --------
    >>> xml = valid_period_xml(tac="TAF YUDO 302100Z 3022/0102", now="2026-12-30T21:00:00Z")
    >>> print(xml.splitlines()[3].strip())
    <gml:endPosition>2027-01-01T02:00:00Z</gml:endPosition>
    """
    nil = f'  <iwxxm:validPeriod nilReason="{NIL_MISSING}"/>\n'
    match = _VALID_6.search(tac) or _VALID_4.search(tac)
    if match is None:
        return nil
    parts = match.groups()
    if len(parts) == 6:
        bday, bhour, bmin, eday, ehour, emin = map(int, parts)
    else:
        bday, bhour, eday, ehour = map(int, parts)
        bmin = emin = 0
    # A period that ends on its first day, at or before its start, is a typing error.
    if bday == eday and (ehour, emin) <= (bhour, bmin):
        return nil
    try:
        first = _nearest_date(day=bday, near=bulletin_day() or date.fromisoformat(now[:10]))
        last = _nearest_date(day=eday, near=first)
    except ValueError:
        return nil
    if last < first:
        return nil
    begin = f"{first}T{bhour:02d}:{bmin:02d}:00Z"
    end = f"{last}T{ehour:02d}:{emin:02d}:00Z"
    return (
        "  <iwxxm:validPeriod>\n"
        '    <gml:TimePeriod gml:id="t.valid">\n'
        f"      <gml:beginPosition>{begin}</gml:beginPosition>\n"
        f"      <gml:endPosition>{end}</gml:endPosition>\n"
        "    </gml:TimePeriod>\n"
        "  </iwxxm:validPeriod>\n"
    )


def unit_xml(tag: str, name: str | None, *, unit_type: str) -> str:
    r"""
    Build an issuing-unit element.

    Parameters
    ----------
    tag : str
        IWXXM element local name.

    name : str | None
        Centre or unit name from the TAC, or ``None``.

    unit_type : str
        AIXM unit type.

    Returns
    -------
    str
        The unit element, nil when ``name`` is absent.

    Examples
    --------
    >>> unit_xml(tag="originatingCentre", name=None, unit_type="OTHER:SVO")
    '  <iwxxm:originatingCentre nilReason="http://codes.wmo.int/common/nil/missing"/>\n'
    """
    if not name:
        return f'  <iwxxm:{tag} nilReason="{NIL_MISSING}"/>\n'
    safe = escape(data=name)
    designator = ""
    if re.fullmatch(pattern=r"[A-Z0-9]{4}", string=name):
        designator = f"\n        <aixm:designator>{safe}</aixm:designator>"
    return (
        f"  <iwxxm:{tag}>\n"
        f'    <aixm:Unit gml:id="unit.{tag}">\n'
        "      <aixm:timeSlice>\n"
        f'        <aixm:UnitTimeSlice gml:id="unit.ts.{tag}">\n'
        "          <gml:validTime/>\n"
        "          <aixm:interpretation>SNAPSHOT</aixm:interpretation>\n"
        f"          <aixm:name>{safe}</aixm:name>\n"
        f"          <aixm:type>{unit_type}</aixm:type>{designator}\n"
        "        </aixm:UnitTimeSlice>\n"
        "      </aixm:timeSlice>\n"
        "    </aixm:Unit>\n"
        f"  </iwxxm:{tag}>\n"
    )


def advisory_centre(tac: str, label: str) -> str | None:
    r"""
    Return the name of the advisory centre on the line of ``label``.

    Parameters
    ----------
    tac : str
        Original TAC text.

    label : str
        One of ``VAAC``, ``TCAC``, ``SWXC`` or ``SVO``.

    Returns
    -------
    str | None
        Name in capitals, as AIXM requires, or ``None`` when the line is absent or has no value.

    Examples
    --------
    >>> advisory_centre(tac="VA ADVISORY\nVAAC: Buenos Aires", label="VAAC")
    'BUENOS AIRES'
    """
    match = _ADVISORY_CENTRE[label].search(tac)
    return match.group(1).upper() if match else None


__all__ = [
    "IWXXM_NAMESPACES",
    "NIL_MISSING",
    "REPORT_ELEMENTS",
    "UNRELIABLE_TAC",
    "advisory_centre",
    "content_bounds",
    "should_quarantine",
    "unit_xml",
    "valid_period_xml",
]
