"""Turn the days and hours of a TAF into dates."""

from __future__ import annotations

from typing import Any

from tac2iwxxm.time_anchor import iso_stamp


def taf_day_hour_stamp(ir: dict[str, Any], ddhh: str, *, minute: int = 0) -> str:
    """
    Give the month and year of a day and hour in a TAF.

    Parameters
    ----------
    ir : dict[str, Any]
        Values of the TAF heading.
    ddhh : str
        Day and hour, such as ``3018``.
    minute : int, optional
        Minute.

    Returns
    -------
    str
        UTC time. Without a bulletin date the year and month are those of the examples.

    Examples
    --------
    >>> heading = {"station": "TKPK", "valid_from_day": 30, "valid_from_hour": 12, "valid_to_day": 1, "valid_to_hour": 18}
    >>> taf_day_hour_stamp(heading, "0106")
    '2023-07-01T06:00:00Z'
    """
    legacy = "2012-08" if ir.get("station") == "YUDO" else "2023-06"
    day = int(ddhh[0:2])
    hour = int(ddhh[2:4])
    start = int(ir["valid_from_day"])
    # Only a TAF that runs into the next month has a later time with a smaller day.
    period_start_day = start if int(ir["valid_to_day"]) < start else min(day, start)
    return iso_stamp(ir, day, hour, minute, legacy=legacy, period_start_day=period_start_day)


def taf_valid_end_stamp(ir: dict[str, Any]) -> str:
    """
    Give the end of the valid period of a TAF.

    Parameters
    ----------
    ir : dict[str, Any]
        Values of the TAF heading.

    Returns
    -------
    str
        UTC time.

    Examples
    --------
    >>> heading = {"station": "TKPK", "valid_from_day": 30, "valid_from_hour": 12, "valid_to_day": 1, "valid_to_hour": 18}
    >>> taf_valid_end_stamp(heading)
    '2023-07-01T18:00:00Z'
    """
    legacy = "2012-08" if ir.get("station") == "YUDO" else "2023-06"
    return iso_stamp(
        ir,
        int(ir["valid_to_day"]),
        int(ir["valid_to_hour"]),
        0,
        legacy=legacy,
        period_start_day=int(ir["valid_from_day"]),
    )


def taf_valid_begin_stamp(ir: dict[str, Any]) -> str:
    """
    Give the start of the valid period of a TAF.

    Parameters
    ----------
    ir : dict[str, Any]
        Values of the TAF heading.

    Returns
    -------
    str
        UTC time.

    Examples
    --------
    >>> heading = {"station": "TKPK", "valid_from_day": 30, "valid_from_hour": 12, "valid_to_day": 1, "valid_to_hour": 18}
    >>> taf_valid_begin_stamp(heading)
    '2023-06-30T12:00:00Z'
    """
    legacy = "2012-08" if ir.get("station") == "YUDO" else "2023-06"
    return iso_stamp(
        ir,
        int(ir["valid_from_day"]),
        int(ir["valid_from_hour"]),
        0,
        legacy=legacy,
        period_start_day=int(ir["valid_from_day"]),
    )


__all__ = ["taf_day_hour_stamp", "taf_valid_begin_stamp", "taf_valid_end_stamp"]
