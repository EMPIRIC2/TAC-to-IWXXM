"""VONA ``DUR`` text as an ISO 8601 duration, shared by the emitter and the convert warning."""

from __future__ import annotations

import re

# Days, hours and minutes in that order, each at most once. A separator counts only
# before the next number, so any other text makes the whole value unreadable.
_DUR_SEPARATOR = r"(?:\s*(?:,\s*)?(?:\bAND\s+)?(?=[0-9]))?"
_DUR = re.compile(
    r"(?=[0-9])(?:([0-9]+)\s*DAYS?)?"
    + _DUR_SEPARATOR
    + r"(?:([0-9]+)\s*HR?)?"
    + _DUR_SEPARATOR
    + r"(?:([0-9]+)\s*M(?:IN)?)?"
)


def vona_iso_duration(text: str) -> str:
    """
    Turn a VONA ``DUR`` value such as ``2HR`` or ``1 DAY 2HR`` into ISO 8601.

    The whole text must be days, hours and minutes. A partly read value would put
    a wrong duration in the IWXXM.

    Parameters
    ----------
    text : str
        ``DUR`` field text.

    Returns
    -------
    str
        ISO 8601 duration such as ``PT2H``, or ``""`` when any of the
        text cannot be read or the duration is zero.

    Examples
    --------
    >>> vona_iso_duration("1HR 30MIN")
    'PT1H30M'
    >>> vona_iso_duration("1 DAY 2HR")
    'P1DT2H'
    >>> vona_iso_duration("APPROX 2HR")
    ''
    """
    match = _DUR.fullmatch(text.strip().upper())
    if match is None:
        return ""
    days, hours, minutes = (int(value or 0) for value in match.groups())
    if not days and not hours and not minutes:
        return ""
    time = (f"{hours}H" if hours else "") + (f"{minutes}M" if minutes else "")
    return "P" + (f"{days}D" if days else "") + (f"T{time}" if time else "")
