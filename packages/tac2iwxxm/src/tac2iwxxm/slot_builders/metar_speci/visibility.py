"""Read the visibility and the runway visual range."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.slot_builders.metar_speci.units import parse_statute_mile_fraction
from tac2iwxxm.unread_text import TacReader
from tac2iwxxm.visibility_measure import (
    METAR_STATUTE_MILE_GROUP,
    prevailing_from_kilometres,
    prevailing_from_metre_group,
    prevailing_from_statute_miles,
)

_VIS_SM = METAR_STATUTE_MILE_GROUP


# Regional / non-Annex-3 kilometre form (e.g. Papua New Guinea ``10KM``) → metres.
_VIS_KM = re.compile(r"(?<![\w/])(?P<vis>\d{1,3})KM(?![\w/])")


_VIS_M = re.compile(r"(?<![\w/])(?P<vis>\d{4})(?=NDV\b|(?![\w/]))")
_VIS_MIN = re.compile(r"(?<![\w/])(?P<vis>\d{4})(?P<dir>N|NE|E|SE|S|SW|W|NW)(?![\w/])")
_VIS_NOT_OBS = re.compile(r"(?<![\w/])////(?:SM)?(?![\w/])")


_RVR = re.compile(
    r"(?<![\w/])R(?P<rwy>\d{2}[LCR]?)/(?:/{3,4}|(?P<op>[PM])?(?P<val>\d{4})(?:V(?P<max_op>[PM])?(?P<max>\d{4}))?"
    r"(?:(?P<tend>[UDN])(?P<ft>FT)?|(?P<ft_ca>FT)(?:/?(?P<tend_ca>[UDN]))?)?)(?![\w/])"
)


_COMPASS_DEG = {
    "N": 360,
    "NE": 45,
    "E": 90,
    "SE": 135,
    "S": 180,
    "SW": 225,
    "W": 270,
    "NW": 315,
}


def assign_metres(target: dict[str, Any], measured: tuple[int, bool]) -> bool:
    """
    Store the prevailing visibility in metres.

    Parameters
    ----------
    target : dict[str, Any]
        Observation or trend that receives the visibility.
    measured : tuple[int, bool]
        Metres, and whether the visibility is that or more.

    Returns
    -------
    bool
        Always true, because a visibility was stored.
    """
    target["visibility_m"], target["visibility_above"] = measured
    return True


def read_prevailing_visibility(reader: TacReader, target: dict[str, Any]) -> bool:
    """
    Read the prevailing visibility in statute miles, kilometres or metres.

    Parameters
    ----------
    reader : TacReader
        Text of the observation or of one trend.
    target : dict[str, Any]
        Observation or trend that receives the visibility.

    Returns
    -------
    bool
        Whether there is such a group.
    """
    miles = reader.take(_VIS_SM)
    if miles is not None:
        sm = parse_statute_mile_fraction(miles.group("vis"))
        whole = int(sm)
        target["visibility_sm"] = whole if sm == whole else sm
        metres, above = prevailing_from_statute_miles(sm)
        if miles.group("mod") == "M":
            target["visibility_below"] = True
        return assign_metres(target, (metres, above or miles.group("mod") == "P"))
    kilometres = reader.take(_VIS_KM)
    if kilometres is not None:
        target["visibility_km"] = int(kilometres.group("vis"))
        return assign_metres(target, prevailing_from_kilometres(target["visibility_km"]))
    metres_group = reader.take(_VIS_M)
    if metres_group is None:
        return False
    return assign_metres(target, prevailing_from_metre_group(int(metres_group.group("vis"))))


def read_visibility(reader: TacReader, ir: dict[str, Any], *, trends: str) -> None:
    """
    Read the prevailing and the minimum visibility of the observation.

    Parameters
    ----------
    reader : TacReader
        Text of the observation.
    ir : dict[str, Any]
        Observation that receives the visibility.
    trends : str
        Text of the trends. ``////`` can be there and not in the observation (#1562).
    """
    if reader.take(_VIS_NOT_OBS) is not None:
        ir["visibility_not_observable"] = True
        return
    found = read_prevailing_visibility(reader, ir)
    minimum = reader.take(_VIS_MIN)
    if minimum is not None:
        ir["min_visibility_m"] = int(minimum.group("vis"))
        ir["min_visibility_dir_deg"] = _COMPASS_DEG[minimum.group("dir")]
        if not found:
            # ``2000E`` alone is the visibility too.
            found = assign_metres(ir, prevailing_from_metre_group(ir["min_visibility_m"]))
    if not found:
        key = "visibility_not_observable" if _VIS_NOT_OBS.search(trends) else "visibility_missing"
        ir[key] = True


def _rvr_entry(group: re.Match[str]) -> dict[str, Any]:
    """
    Return the visual range of one runway.

    Parameters
    ----------
    group : re.Match[str]
        A match of ``_RVR``.

    Returns
    -------
    dict[str, Any]
        Runway, range in metres and tendency.
    """
    if group.group("val") is None:
        return {"runway": group.group("rwy"), "not_observable": True}
    # US / CA FT → metres; ICAO metre groups stay as-is.
    metre = 0.3048 if group.group("ft") or group.group("ft_ca") else 1
    low = round(int(group.group("val")) * metre)
    entry: dict[str, Any] = {
        "runway": group.group("rwy"),
        "tendency": {"U": "UPWARD", "D": "DOWNWARD", "N": "NO_CHANGE"}.get(
            group.group("tend") or group.group("tend_ca") or ""
        ),
    }
    if group.group("max") is None:
        operator = {"P": "ABOVE", "M": "BELOW"}.get(group.group("op") or "")
        return {**entry, "mean_m": low, "operator": operator}
    return {
        **entry,
        "variable": True,
        "min_m": low,
        "max_m": round(int(group.group("max")) * metre),
    }


def read_rvr(reader: TacReader, ir: dict[str, Any]) -> None:
    """
    Read the visual range of every runway.

    Parameters
    ----------
    reader : TacReader
        Text of the observation.
    ir : dict[str, Any]
        Observation. The first runway is in ``rvr`` and the others are in ``more_rvr``.
    """
    groups = reader.take_all(_RVR)
    if not groups:
        return
    first, *others = [_rvr_entry(group) for group in groups]
    ir["rvr"] = first
    if others:
        ir["more_rvr"] = others
    # The schema has only a mean, so the two ends of a range are left out.
    ranges = [group.group() for group in groups if group.group("max")]
    if ranges:
        ir["us_only_text"] = ranges


__all__ = ["assign_metres", "read_prevailing_visibility", "read_rvr", "read_visibility"]
