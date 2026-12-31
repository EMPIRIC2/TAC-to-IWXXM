"""Read the ash clouds, their winds and their movement."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.slot_builders.vaa_tca.fields import clean_text
from tac2iwxxm.slot_builders.vaa_tca.patterns import DIR_DEG
from tac2iwxxm.slot_builders.vaa_tca.positions import point_to_pair, position_list

_POINT = re.compile(r"(?P<ns>[NS])(?P<lat>\d{4})\s+(?P<ew>[EW])(?P<lon>\d{5})")


_LAYER_WIND = re.compile(
    r"(?:\bWINDS?\s+)?\b(?:SFC/FL(?P<top>\d{2,3})|FL(?P<lo>\d{2,3})(?:/(?P<hi>\d{2,3}))?)\s+"
    r"(?:(?P<vrb>VRB)|(?P<dir>\d{3})/)(?P<spd>\d{1,3})\s*(?P<unit>KT|MPS)\b",
)


_MOV = re.compile(
    r"\bMOV\s+(?P<dir>NNE|ENE|ESE|SSE|SSW|WSW|WNW|NNW|NE|SE|SW|NW|N|E|S|W)"
    r"\s+(?P<spd>\d+)(?P<range>-\d+)?\s*(?P<unit>KT|KM/?H|MPS)\b",
    re.IGNORECASE,
)


_FL_BAND = re.compile(r"\bFL(?P<lo>\d{2,3})/(?P<hi>\d{2,3})\b", re.IGNORECASE)
_SFC_FL = re.compile(r"\bSFC/FL(?P<hi>\d{2,3})\b", re.IGNORECASE)


_CLOUD_CHUNK = re.compile(
    r"(?P<level>(?:FL\d{2,3}/\d{2,3}|SFC/FL\d{2,3}))\s+"
    r"(?P<body>.*?)(?=(?:FL\d{2,3}/\d{2,3}|SFC/FL\d{2,3}|NO\s+VA\s+EXP|$))",
    re.IGNORECASE | re.DOTALL,
)


def _vaa_motion(match: re.Match[str]) -> dict[str, int | float]:
    """
    Record ash-cloud direction and speed, keeping kilometres per hour distinct from knots.

    Parameters
    ----------
    match : re.Match[str]
        ``MOV`` group with a compass point, speed, and unit.

    Returns
    -------
    dict[str, int | float]
        ``motion_dir_deg`` plus either ``motion_speed_kmh`` or ``motion_speed_kt``.
    """
    recorded: dict[str, int | float] = {"motion_dir_deg": DIR_DEG[match.group("dir").upper()]}
    speed = int(match.group("spd"))
    unit = match.group("unit").upper().replace("/", "")
    if unit == "MPS":
        recorded["motion_speed_kmh"] = round(speed * 3.6)
    elif unit == "KMH":
        recorded["motion_speed_kmh"] = speed
    else:
        recorded["motion_speed_kt"] = speed
    return recorded


def read_ash_clouds(blob: str, *, motion: bool = True) -> tuple[list[dict[str, Any]], str]:
    """
    Read ash clouds and report the text that no cloud was built from.

    Parameters
    ----------
    blob : str
        Field value.

    motion : bool, optional
        ``False`` for forecasts: the IWXXM forecast cloud has no motion, so
        ``MOV`` text counts as left out.

    Returns
    -------
    tuple[list[dict[str, Any]], str]
        The clouds, and the text left out (empty when all was read).
    """
    upper = clean_text(blob).upper()
    clouds: list[dict[str, Any]] = []
    left: list[str] = []
    pos = 0
    for match in _CLOUD_CHUNK.finditer(upper):
        left.append(upper[pos : match.start()])
        pos = match.end()
        level = match.group("level")
        body = match.group("body")
        points = [
            point_to_pair(m.group("ns"), m.group("lat"), m.group("ew"), m.group("lon")) for m in _POINT.finditer(body)
        ]
        if len(set(points)) < 3:
            # Fewer than three points enclose no area.
            left.append(match.group(0))
            continue
        cloud: dict[str, Any] = {"pos_list": position_list(points)}
        sfc = _SFC_FL.search(level)
        band = _FL_BAND.search(level)
        if sfc:
            cloud["lower"] = "GND"
            cloud["lower_ref"] = "SFC"
            cloud["upper_fl"] = int(sfc.group("hi"))
            cloud["upper_ref"] = "STD"
        elif band:  # pragma: no branch — CLOUD_CHUNK levels are SFC or FL band
            cloud["lower_fl"] = int(band.group("lo"))
            cloud["upper_fl"] = int(band.group("hi"))
            cloud["lower_ref"] = "STD"
            cloud["upper_ref"] = "STD"
        rest = _POINT.sub(" ", body)
        mov = _MOV.search(rest) if motion else None
        if mov:
            cloud.update(_vaa_motion(mov))
            if not mov.group("range"):
                rest = rest.replace(mov.group(0), " ")
        left.append(re.sub(r"(?<!\S)-+(?!\S)", " ", rest))
        clouds.append(cloud)
    left.append(upper[pos:])
    return clouds, " ".join(" ".join(left).split())


def layer_winds(text: str) -> tuple[list[dict[str, Any]], str]:
    """
    Read the winds given when ash is not identifiable from satellite data.

    Parameters
    ----------
    text : str
        Text after ``VA NOT IDENTIFIABLE FM SATELLITE DATA``.

    Returns
    -------
    tuple[list[dict[str, Any]], str]
        One entry for each layer, and the text left out.
    """
    winds: list[dict[str, Any]] = []
    for m in _LAYER_WIND.finditer(text):
        upper_fl = int(m.group("top") or m.group("hi") or m.group("lo"))
        winds.append(
            {
                "lower_fl": None if m.group("top") else int(m.group("lo")),
                "upper_fl": upper_fl,
                "direction_deg": None if m.group("vrb") else int(m.group("dir")),
                "speed": int(m.group("spd")),
                "speed_uom": "[kn_i]" if m.group("unit") == "KT" else "m/s",
            }
        )
    return winds, " ".join(_LAYER_WIND.sub(" ", text).split())


__all__ = ["layer_winds", "read_ash_clouds"]
