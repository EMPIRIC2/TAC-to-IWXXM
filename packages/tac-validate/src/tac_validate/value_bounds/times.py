"""Times that do not exist, and periods in the wrong order.

A TAC gives only the day of the month, so a period may run into the next month.
"""

from __future__ import annotations

import re
from datetime import date

from tac_validate.models import Issue
from tac_validate.value_bounds.spans import Part

DAY = 24 * 60
TAF_USUAL_MINUTES = 30 * 60
# Longer than any report period; a gap this long means the order is wrong.
_LONGEST = 7 * DAY

_CLOCK = re.compile(r"(?<!\S)(\d{2})(\d{2})(\d{2})Z(?!\S)")
_PERIOD = re.compile(r"(?<!\S)(\d{2})(\d{2})/(\d{2})(\d{2})(?!\S)")
_TREND = re.compile(r"(?<!\S)(?:FM|TL|AT)(\d{2})(\d{2})(?!\S)")
_TEMPERATURE = re.compile(r"(?<!\S)T[XN]M?\d{2}/(\d{2})(\d{2})Z(?!\S)")
_FROM = re.compile(r"(?<!\S)FM(\d{2})(\d{2})(\d{2})(?!\S)")
_VALID = re.compile(r"(?<!\S)(\d{2})(\d{2})(\d{2})/(\d{2})(\d{2})(\d{2})(?!\S)")
_AT = re.compile(r"(?<=AT )(\d{2})(\d{2})Z(?!\S)")
_FULL = re.compile(r"(?<!\S)(\d{4})(\d{2})(\d{2})/(\d{2})(\d{2})Z(?!\S)")
_DAY_TIME = re.compile(r"(?<!\S)(\d{2})/(\d{2})(\d{2})Z(?!\S)")
_ISSUED = re.compile(r"\bDTG:\s*(\d{8}/\d{4}Z)")
_NEXT = re.compile(r"\bNXT (?:ADVISORY|MSG|NOTICE):[^\n:]*?(\d{8}/\d{4}Z)")


def _exists(day: str, hour: str, minute: str = "00") -> bool:
    """
    Tell whether a day and time can exist.

    Parameters
    ----------
    day : str
        Day of the month.
    hour : str
        Hour; 24 is midnight at the end of the day.
    minute : str, optional
        Minute. By default ``"00"``.

    Returns
    -------
    bool
        True for a real time.
    """
    return 1 <= int(day) <= 31 and int(hour) * 60 + int(minute) <= DAY and int(minute) <= 59


def _minutes(day: str, hour: str, minute: str = "00") -> int:
    """
    Return the minutes from the start of the month.

    Parameters
    ----------
    day : str
        Day of the month.
    hour : str
        Hour.
    minute : str, optional
        Minute. By default ``"00"``.

    Returns
    -------
    int
        Minutes.
    """
    return int(day) * DAY + int(hour) * 60 + int(minute)


def _after(start: int, end: int, day: str) -> int:
    """
    Return the minutes from one time to a later one, over a month end if needed.

    Parameters
    ----------
    start : int
        First time, in minutes from the start of its month.
    end : int
        Second time.
    day : str
        Day of the first time as written; hour 24 is still that day.

    Returns
    -------
    int
        Minutes, or a negative number when the second time is not later.
    """
    gap = end - start
    if gap >= 0:
        return gap
    # The month may have 28 to 31 days, but not fewer than the day of the first time.
    shortest = max(28, int(day))
    rolled = [gap + days * DAY for days in range(shortest, 32) if gap + days * DAY >= 0]
    return min(rolled) if rolled and min(rolled) <= _LONGEST else gap


def _change_groups(part: Part, period: re.Match[str]) -> list[Issue]:
    """
    Check the change groups of a TAF against its period.

    Parameters
    ----------
    part : Part
        TAF.
    period : re.Match[str]
        Period of the TAF.

    Returns
    -------
    list[Issue]
        Findings.
    """
    issues: list[Issue] = []
    first = _minutes(period[1], period[2])
    length = _after(first, _minutes(period[3], period[4]), period[1])
    for match in _PERIOD.finditer(part.text, period.end()):
        if not (_exists(match[1], match[2]) and _exists(match[3], match[4])):
            issues.append(part.issue("TIME_IMPOSSIBLE", match))
            continue
        start, end = _minutes(match[1], match[2]), _minutes(match[3], match[4])
        if _after(start, end, match[1]) <= 0:
            issues.append(part.issue("PERIOD_END_BEFORE_START", match))
        elif not 0 <= _after(first, start, period[1]) <= _after(first, end, period[1]) <= length:
            issues.append(part.issue("CHANGE_OUTSIDE_PERIOD", match))
    for match in _FROM.finditer(part.text, period.end()):
        if not _exists(*match.groups()):
            issues.append(part.issue("TIME_IMPOSSIBLE", match))
        elif not 0 <= _after(first, _minutes(*match.groups()), period[1]) <= length:
            issues.append(part.issue("CHANGE_OUTSIDE_PERIOD", match))
    return issues


def check_taf_times(part: Part, product: str) -> list[Issue]:
    """
    Check the times of a METAR, SPECI or TAF.

    Parameters
    ----------
    part : Part
        Report.
    product : str
        TAC product in upper case.

    Returns
    -------
    list[Issue]
        Findings.
    """
    issues = [
        part.issue("TIME_IMPOSSIBLE", match) for match in _CLOCK.finditer(part.text) if not _exists(*match.groups())
    ]
    if product != "TAF":
        # A trend has no day.
        return issues + [
            part.issue("TIME_IMPOSSIBLE", match)
            for match in _TREND.finditer(part.text)
            if not _exists("01", match[1], match[2])
        ]
    issues += [
        part.issue("TIME_IMPOSSIBLE", match)
        for match in _TEMPERATURE.finditer(part.text)
        if not _exists(match[1], match[2])
    ]
    period = _PERIOD.search(part.text)
    if period is None:
        return issues
    if not (_exists(period[1], period[2]) and _exists(period[3], period[4])):
        return [*issues, part.issue("TIME_IMPOSSIBLE", period)]
    length = _after(_minutes(period[1], period[2]), _minutes(period[3], period[4]), period[1])
    if length <= 0:
        return [*issues, part.issue("PERIOD_END_BEFORE_START", period)]
    if length > TAF_USUAL_MINUTES:
        issues.append(part.issue("TAF_PERIOD_UNUSUAL", period))
    return issues + _change_groups(part, period)


def check_warning_times(part: Part) -> list[Issue]:
    """
    Check the times of a SIGMET or AIRMET.

    Parameters
    ----------
    part : Part
        Report.

    Returns
    -------
    list[Issue]
        Findings.
    """
    issues = [
        part.issue("TIME_IMPOSSIBLE", match)
        for match in _AT.finditer(part.text)
        if not _exists("01", match[1], match[2])
    ]
    for match in _VALID.finditer(part.text):
        start, end = match.groups()[:3], match.groups()[3:]
        if not (_exists(*start) and _exists(*end)):
            issues.append(part.issue("TIME_IMPOSSIBLE", match))
        elif _after(_minutes(*start), _minutes(*end), start[0]) <= 0:
            issues.append(part.issue("PERIOD_END_BEFORE_START", match))
    return issues


def _is_date(year: str, month: str, day: str) -> bool:
    """
    Tell whether a calendar date exists.

    Parameters
    ----------
    year : str
        Year.
    month : str
        Month.
    day : str
        Day.

    Returns
    -------
    bool
        True for a real date.
    """
    try:
        date(int(year), int(month), int(day))
    except ValueError:
        return False
    return True


def check_advisory_times(part: Part) -> list[Issue]:
    """
    Check the times of an advisory or a VONA.

    Parameters
    ----------
    part : Part
        Advisory.

    Returns
    -------
    list[Issue]
        Findings.
    """
    issues = [
        part.issue("TIME_IMPOSSIBLE", match)
        for match in _FULL.finditer(part.text)
        if not (_is_date(match[1], match[2], match[3]) and _exists("01", match[4], match[5]))
    ]
    issues += [
        part.issue("TIME_IMPOSSIBLE", match) for match in _DAY_TIME.finditer(part.text) if not _exists(*match.groups())
    ]
    issued, following = _ISSUED.search(part.text), _NEXT.search(part.text)
    # Year first, so the text order is the time order.
    if not issues and issued and following and following[1] < issued[1]:
        issues.append(part.issue("NEXT_ISSUE_BEFORE_THIS", following, 1))
    return issues


__all__ = ["check_advisory_times", "check_taf_times", "check_warning_times"]
