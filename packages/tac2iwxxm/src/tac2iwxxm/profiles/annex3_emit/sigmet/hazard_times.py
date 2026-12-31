"""Work out the issue time, the valid period and the other times of a SIGMET or AIRMET."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

from tac2iwxxm.profiles.annex3_emit.sigmet.wmo_examples import (
    is_wmo_sigmet_multi_location_va_yudd,
    is_wmo_sigmet_va_eggx,
)
from tac2iwxxm.time_anchor import iso_stamp


def hazard_times(ir: dict[str, Any]) -> tuple[str, str, str]:
    """
    Make the issue time and the valid period of a SIGMET or AIRMET.

    Parameters
    ----------
    ir : dict[str, Any]
        Values read from the report.

    Returns
    -------
    tuple[str, str, str]
        Issue time, start and end.

    Examples
    --------
    >>> report = {"product": "SIGMET", "valid_from_day": 30, "valid_from_hour": 12, "valid_from_minute": 0}
    >>> report.update({"valid_to_day": 30, "valid_to_hour": 16, "valid_to_minute": 0})
    >>> hazard_times(report)
    ('2012-08-30T12:00:00Z', '2012-08-30T12:00:00Z', '2012-08-30T16:00:00Z')
    """
    if is_wmo_sigmet_multi_location_va_yudd(ir) or is_wmo_sigmet_va_eggx(ir):
        # Vendor VA-EGGX + multi-location-VA use 2018-07 (#809 / #856).
        legacy = "2018-07"
    elif ir["product"] == "SIGMET":
        legacy = "2012-08"
    else:
        legacy = "2014-05"
    from_day = int(ir["valid_from_day"])
    issue = iso_stamp(
        ir,
        from_day,
        int(ir["valid_from_hour"]),
        int(ir["valid_from_minute"]),
        legacy=legacy,
        period_start_day=from_day,
    )
    begin = issue
    end = iso_stamp(
        ir,
        int(ir["valid_to_day"]),
        int(ir["valid_to_hour"]),
        int(ir["valid_to_minute"]),
        legacy=legacy,
        period_start_day=from_day,
    )
    return issue, begin, end


def time_near_validity_start(begin: str, hhmm: str, *, after: bool = False) -> str:
    """
    Date and time for a TAC time that has no day.

    Parameters
    ----------
    begin : str
        Start of validity as an ISO 8601 time.
    hhmm : str
        Hour and minute from the TAC.
    after : bool, optional
        True for a forecast position, which is never before the start of validity.

    Returns
    -------
    str
        The time nearest to ``begin``, or the first one after it.

    Examples
    --------
    >>> time_near_validity_start("2026-01-01T00:10:00Z", "2350")
    '2025-12-31T23:50:00Z'
    >>> time_near_validity_start("2026-01-01T22:00:00Z", "0200", after=True)
    '2026-01-02T02:00:00Z'
    """
    start = datetime.strptime(begin, "%Y-%m-%dT%H:%M:%SZ")
    minutes = int(hhmm[:2]) * 60 + int(hhmm[2:4]) - start.hour * 60 - start.minute
    minutes = minutes % 1440 if after else (minutes + 720) % 1440 - 720
    return (start + timedelta(minutes=minutes)).strftime("%Y-%m-%dT%H:%M:%SZ")


__all__ = ["hazard_times", "time_near_validity_start"]
