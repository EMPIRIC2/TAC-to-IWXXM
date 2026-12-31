"""Read the time of an observation."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any


def observation_stamp(ir: dict[str, Any], *, hhmm: str | None = None) -> str:
    """
    Return the time of the observation, or the time of a trend.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed header.
    hhmm : str | None, optional
        Hour and minute of a trend. A time before the observation is on the next day.

    Returns
    -------
    str
        UTC timestamp.
    """
    from tac2iwxxm.time_anchor import iso_stamp

    # Match annex3 emit stamp month/year for YUDO WMO examples.
    legacy = "2012-08" if str(ir.get("station")) == "YUDO" else "2023-06"
    observed = f"{int(ir['hour']):02d}{int(ir['minute']):02d}"
    time = hhmm or observed
    stamp = iso_stamp(ir, int(ir["day"]), int(time[:2]), int(time[2:]), legacy=legacy)
    if time >= observed:
        return stamp
    next_day = date.fromisoformat(f"{stamp[:7]}-01") + timedelta(days=int(ir["day"]))
    return f"{next_day.isoformat()}{stamp[10:]}"


__all__ = ["observation_stamp"]
