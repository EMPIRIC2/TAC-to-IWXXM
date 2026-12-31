"""Read the wind and the wind shear."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.slot_builders.metar_speci.patterns import WIND
from tac2iwxxm.unread_text import TacReader

_WIND_SHEAR = re.compile(r"\bWS\s+(?:(?P<all>ALL\s+RWYS?)|(?:RWY|R)(?P<rwy>\d{2}[LCR]?))(?![\w/])")


def read_wind(reader: TacReader, target: dict[str, Any]) -> bool:
    """
    Read the surface wind.

    Parameters
    ----------
    reader : TacReader
        Text of the observation or of one trend.
    target : dict[str, Any]
        Observation or trend that receives the wind.

    Returns
    -------
    bool
        Whether there is a wind group.
    """
    wind = reader.take(WIND)
    if wind is None:
        return False
    direction, speed, gust = wind.group("dir"), wind.group("spd"), wind.group("gust")
    if direction == "///" and speed == "//":
        target["wind_not_observable"] = True
        return True
    target["wind_variable"] = direction == "VRB"
    target["wind_dir_deg"] = int(direction) if direction.isdigit() else None
    target["wind_dir_not_observable"] = direction == "///"
    metres_per_second = wind.group("uom") == "MPS"
    for name, value, above in (("speed", speed, "above"), ("gust", gust, "gust_above")):
        if value is None:
            continue
        if value == "//":
            target["wind_speed_not_observable"] = True
            continue
        target[f"wind_{name}_kt"] = round(int(value) * 1.94384) if metres_per_second else int(value)
        if metres_per_second:
            target[f"wind_{name}_mps"] = int(value)
        if wind.group(above):
            target[f"wind_{name}_above"] = True
    return True


def read_wind_shear(reader: TacReader, ir: dict[str, Any]) -> None:
    """
    Read the runways with wind shear.

    Parameters
    ----------
    reader : TacReader
        Text of the observation.
    ir : dict[str, Any]
        Observation. ``ALL`` stands for all runways.
    """
    groups = reader.take_all(_WIND_SHEAR)
    if groups:
        everywhere = any(group.group("all") for group in groups)
        ir["wind_shear_runways"] = ["ALL"] if everywhere else [group.group("rwy") for group in groups]


__all__ = ["read_wind", "read_wind_shear"]
