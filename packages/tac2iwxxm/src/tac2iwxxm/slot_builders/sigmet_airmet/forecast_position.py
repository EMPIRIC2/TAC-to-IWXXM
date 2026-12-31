"""Read the forecast position of a hazard."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.slot_builders.sigmet_airmet.areas import read_geometry
from tac2iwxxm.slot_builders.sigmet_airmet.motion_levels import apply_levels
from tac2iwxxm.slot_builders.sigmet_airmet.patterns import HAZARD_TIME, NO_VA_EXP, TC_PSN
from tac2iwxxm.slot_builders.sigmet_airmet.points import point_lat_lon
from tac2iwxxm.unread_text import TacReader


def forecast_position_start(text: str) -> int:
    """
    Index where the forecast position starts, for example ``FCST AT 1600Z WI ...`` after the observed area.

    Parameters
    ----------
    text : str
        Body text of one area.

    Returns
    -------
    int
        Index of the group, or the length of ``text`` when there is no forecast position.
    """
    for match in HAZARD_TIME.finditer(text):
        before = text[: match.start()]
        if match.group("kind").upper() == "FCST" and re.search(r"\b(?:OBS|FCST)\b(?!\s*(?:AND\s*)?$)", before, re.I):
            return match.start()
    return len(text)


def read_forecast_position(area: dict[str, Any], reader: TacReader) -> None:
    """
    Read the forecast position at the end of the validity period.

    Parameters
    ----------
    area : dict[str, Any]
        Area being filled.
    reader : TacReader
        Text from ``FCST AT`` on.
    """
    when = HAZARD_TIME.search(reader.text)
    if when is None or when.group("day"):
        return
    later = TacReader(reader.text)
    later.mark(*when.span())
    if area.get("phenomenon") == "TC":
        centre = later.take(TC_PSN)
        if centre is None:
            return
        lat, lon = point_lat_lon(centre)
        area["tropical_cyclone_forecast"] = {"hhmm": when.group("hhmm"), "lat": lat, "lon": lon}
    else:
        position: dict[str, Any] = {"hhmm": when.group("hhmm")}
        apply_levels(position, later)
        read_geometry(position, later)
        if "geometry" not in position:
            if later.take(NO_VA_EXP) is None:
                return
            position["no_va_exp"] = True
        area["forecast_position"] = position
    reader.text = later.text


__all__ = ["forecast_position_start", "read_forecast_position"]
