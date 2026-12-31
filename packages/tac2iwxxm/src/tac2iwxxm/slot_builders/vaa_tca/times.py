"""Read the dates and times of an advisory."""

from __future__ import annotations

import re
from datetime import UTC, datetime, timedelta
from typing import Any

from tac2iwxxm.slot_builders.vaa_tca.fields import clean_text, nil_reason
from tac2iwxxm.slot_builders.vaa_tca.patterns import DAY_HHMM
from tac2iwxxm.time_anchor import short_dtg_to_iso

_DTG_SHORT = re.compile(r"(?P<yyyy>\d{4})(?P<mm>\d{2})(?P<dd>\d{2})/(?P<hh>\d{2})(?P<mi>\d{2})Z")
_NO_NEXT = re.compile(r"\bNO\s+(?:FURTHER|MSG|ADVISORY)\b")


_NEXT_TIME = re.compile(
    r"(?P<before>(?:WILL\s+BE\s+ISSUED\s+BY|NO\s+LATER\s+THAN|NLT|BFR|BY)\s+)?(?P<dtg>(?:\d{8}|\d{2})\s*/\s*\d{4}Z)",
)


def parse_dtg(token: str) -> str | None:
    """
    Read the time of issue of an advisory.

    Parameters
    ----------
    token : str
        Time such as ``20261230/1200Z``.

    Returns
    -------
    str | None
        UTC time, or None when the text has no time.

    Examples
    --------
    >>> parse_dtg("20261230/1200Z")
    '2026-12-30T12:00:00Z'
    """
    token = token.strip()
    m = _DTG_SHORT.search(token.replace(" ", ""))
    if m:
        return f"{m.group('yyyy')}-{m.group('mm')}-{m.group('dd')}T{m.group('hh')}:{m.group('mi')}:00Z"
    # DD/HHMMZ without a year: bulletin anchor or current UTC date (conversion time).
    return short_dtg_to_iso(token)


def day_hhmm_to_iso(token: str, *, issue_iso: str) -> str | None:
    """
    Give the month and year of a day and time in an advisory.

    Parameters
    ----------
    token : str
        Day and time, such as ``01/0600Z``.
    issue_iso : str
        Time of issue.

    Returns
    -------
    str | None
        The matching time nearest to the time of issue, or None.

    Examples
    --------
    >>> day_hhmm_to_iso("01/0600Z", issue_iso="2026-12-31T18:00:00+00:00")
    '2027-01-01T06:00:00Z'
    """
    m = DAY_HHMM.search(token)
    if m is None:
        return None
    issued = datetime.fromisoformat(issue_iso)
    # The TAC gives the day only: take the month that puts it nearest to the issue time.
    near: list[datetime] = []
    for month in (issued.replace(day=1) - timedelta(days=1), issued, issued.replace(day=28) + timedelta(days=4)):
        try:
            near.append(datetime(month.year, month.month, int(m["dd"]), int(m["hh"]), int(m["mi"]), tzinfo=UTC))
        except ValueError:
            continue
    if not near:
        return None
    return iso_time(min(near, key=lambda when: abs(when - issued)))


def iso_time(when: datetime) -> str:
    """
    Format a UTC time for IWXXM.

    Parameters
    ----------
    when : datetime
        UTC time.

    Returns
    -------
    str
        ``YYYY-MM-DDTHH:MM:SSZ``.
    """
    return when.strftime("%Y-%m-%dT%H:%M:%SZ")


def next_advisory(value: str, *, issue_iso: str) -> dict[str, Any]:
    """
    Read ``NXT ADVISORY`` or ``NXT MSG``.

    Parameters
    ----------
    value : str
        Field value.
    issue_iso : str
        Issue time. A time with no year and month is dated from it.

    Returns
    -------
    dict[str, Any]
        ``time``, ``nil_reason``, ``before`` (the time is a latest time) and
        ``read`` (``False`` when some text was left out).
    """
    text = clean_text(value).upper()
    match = _NEXT_TIME.fullmatch(text)
    if match:
        dtg = "".join(match.group("dtg").split())
        return {
            "time": parse_dtg(dtg) if _DTG_SHORT.match(dtg) else day_hhmm_to_iso(dtg, issue_iso=issue_iso),
            "nil_reason": None,
            "before": bool(match.group("before")),
            "read": True,
        }
    if _NO_NEXT.search(text):
        return {"time": None, "nil_reason": "inapplicable", "before": False, "read": True}
    time = parse_dtg(text)
    reason = None if time else "missing"
    return {"time": time, "nil_reason": reason, "before": False, "read": nil_reason(text) is not None}


__all__ = ["day_hhmm_to_iso", "iso_time", "next_advisory", "parse_dtg"]
