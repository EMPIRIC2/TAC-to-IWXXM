"""Read the movement, the levels and the surface conditions."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.slot_builders.sigmet_airmet.patterns import DIR_DEG, SIDE
from tac2iwxxm.slot_builders.sigmet_body import direction_midpoint
from tac2iwxxm.unread_text import TacReader

_FRZLVL_BAND = re.compile(r"\bBTN\s+FRZLVL\s+(?P<rest>AND\s+FL\s?(?P<fl>\d{2,3}))\b", re.IGNORECASE)
_INLINE_FRZLVL = re.compile(r"\bFRZLVL\s+(?P<lo>\d{3})-\d{3}\b", re.IGNORECASE)


# Trailing period after KT/KMH is common on US oceanic (KKCI) bulletins.
_MOV = re.compile(
    rf"\bMOV\s+(?P<dir>{SIDE})(?:\s*-\s*(?P<dir2>{SIDE}))?\b"
    r"(?:\s+(?P<spd>\d+)\s*(?P<unit>KT|KM/?H|MPS)\b)?",
    re.IGNORECASE,
)


_LEVEL_BAND = re.compile(
    r"(?<![\w/])(?:(?P<surface>SFC|GND)|FL\s?(?P<lo_fl>\d{2,3})|(?P<lo>\d{3,5})(?P<lo_unit>FT|M)?)"
    r"/(?:(?P<hi_fl_mark>FL)?\s?(?P<hi_fl>\d{2,3})|(?P<hi>\d{3,5})(?P<hi_unit>FT|M))\b(?!/)",
    re.IGNORECASE,
)


_LEVEL_BETWEEN = re.compile(r"\bBTN\s+FL\s?(?P<lo>\d{2,3})\s+AND\s+FL\s?(?P<hi>\d{2,3})\b", re.IGNORECASE)


_LEVEL_TOP = re.compile(
    r"\b(?:TOPS?\b(?:\s+(?P<top_side>ABV|BLW|TO)\b)?|(?P<side>ABV|BLW))\s*"
    r"(?:FL\s?(?P<fl>\d{2,3})|(?P<height>\d{3,5})(?P<unit>FT|M))\b(?!/)",
    re.IGNORECASE,
)


_LEVEL_SINGLE = re.compile(
    r"(?<![\w/])(?:FL\s?(?P<fl>\d{2,3})|(?P<height>\d{4,5})(?P<unit>FT|M))\b(?!/)", re.IGNORECASE
)


_CAUSE = "BR|DS|DU|DZ|FC|FG|FU|GR|GS|HZ|PL|PO|RA|SA|SG|SN|SQ|SS|VA"


_SURFACE_VISIBILITY = re.compile(
    rf"\bSFC\s+VIS\s+(?P<vis>\d{{3,4}})M\b(?P<cause>(?:\s*\(?\b(?:{_CAUSE})\b\)?)*)",
    re.IGNORECASE,
)


_CLOUD_LAYER = re.compile(
    r"\b(?:BKN|OVC)\s+CLD\s+(?:(?P<surface>SFC)|(?P<base>\d{2,5}))/(?P<above>ABV\s*)?(?P<top>\d{3,5})(?P<unit>FT|M)\b",
    re.IGNORECASE,
)


_SURFACE_WIND = re.compile(r"\bSFC\s+WIND\s+(?P<dir>\d{3})/(?P<spd>\d{2,3})(?P<unit>KT|MPS)\b", re.IGNORECASE)


def apply_motion(ir: dict[str, Any], reader: TacReader) -> None:
    """
    Record movement direction and speed, keeping kilometres per hour distinct from knots.

    Parameters
    ----------
    ir : dict
        Hazard intermediate representation being filled.
    reader : TacReader
        SIGMET or AIRMET body text.

    Returns
    -------
    None
        ``ir`` is updated in place when a movement group matches.
    """
    if ir.get("stationary"):
        return
    mov = reader.take(_MOV)
    if mov is None:
        return
    degrees: float = DIR_DEG[mov.group("dir").upper()]
    if mov.group("dir2"):
        degrees = direction_midpoint(degrees, DIR_DEG[mov.group("dir2").upper()])
    ir["motion_dir_deg"] = degrees
    if mov.group("spd") is None:
        return
    speed = int(mov.group("spd"))
    unit = mov.group("unit").upper().replace("/", "")
    if unit == "MPS":
        ir["motion_speed_kmh"] = round(speed * 3.6)
    elif unit == "KMH":
        ir["motion_speed_kmh"] = speed
    else:
        ir["motion_speed_kt"] = speed


def apply_levels(ir: dict[str, Any], reader: TacReader) -> None:
    """
    Record the vertical limits of an area.

    Parameters
    ----------
    ir : dict
        Hazard intermediate representation being filled.
    reader : TacReader
        SIGMET or AIRMET body text.
    """
    frzlvl_band = _FRZLVL_BAND.search(reader.text)
    inline_frz = reader.take(_INLINE_FRZLVL)
    if inline_frz is not None:
        ir["inline_frzlvl_lo"] = int(inline_frz.group("lo"))
        # IWXXM has no element for the higher freezing level.
        ir["us_only_text"] = [inline_frz.group(0)]
    if frzlvl_band is not None:
        ir["lower_surface"] = "FRZLVL"
        ir["upper_fl"] = int(frzlvl_band.group("fl"))
        # With no height for the freezing level, the lower limit stays unread.
        height_known = inline_frz is not None
        reader.mark(frzlvl_band.start("rest") if not height_known else frzlvl_band.start(), frzlvl_band.end())
        return
    between = reader.take(_LEVEL_BETWEEN)
    if between is not None:
        ir["lower_fl"], ir["upper_fl"] = int(between.group("lo")), int(between.group("hi"))
        return
    band = _LEVEL_BAND.search(reader.text)
    if band is not None and _apply_level_band(ir, band):
        reader.mark(*band.span())
        return
    top = reader.take(_LEVEL_TOP)
    if top is not None:
        side = top.group("top_side") or top.group("side")
        if side:
            ir["top_qualifier"] = side.upper()
        if top.group("fl"):
            ir["top_fl"] = int(top.group("fl"))
        else:
            ir["upper_ft"], ir["upper_unit"] = int(top.group("height")), top.group("unit").upper()
        return
    single = reader.take(_LEVEL_SINGLE)
    if single is None:
        return
    if single.group("fl"):
        ir["lower_fl"] = ir["upper_fl"] = int(single.group("fl"))
    else:
        ir["lower_ft"] = ir["upper_ft"] = int(single.group("height"))
        ir["lower_unit"] = ir["upper_unit"] = single.group("unit").upper()


def _apply_level_band(ir: dict[str, Any], band: re.Match[str]) -> bool:
    """
    Record a lower and an upper limit such as ``SFC/9000FT`` or ``FL250/370``.

    Parameters
    ----------
    ir : dict
        Hazard intermediate representation being filled.
    band : re.Match[str]
        Match of ``_LEVEL_BAND``.

    Returns
    -------
    bool
        False when a number has no unit, for example ``4000/120``.
    """
    lo_unit = band.group("lo_unit") or (band.group("hi_unit") if band.group("lo") else None)
    if band.group("hi_fl") and not band.group("hi_fl_mark") and not band.group("lo_fl"):
        return False
    if band.group("lo") and not lo_unit:
        return False
    if band.group("surface"):
        ir["lower_surface"] = "SFC"
    elif band.group("lo_fl"):
        ir["lower_fl"] = int(band.group("lo_fl"))
    else:
        ir["lower_ft"], ir["lower_unit"] = int(band.group("lo")), str(lo_unit).upper()
    if band.group("hi_fl"):
        ir["upper_fl"] = int(band.group("hi_fl"))
    else:
        ir["upper_ft"], ir["upper_unit"] = int(band.group("hi")), band.group("hi_unit").upper()
    return True


def apply_airmet_surface(ir: dict[str, Any], reader: TacReader) -> None:
    """
    Record surface visibility, cloud layer and surface wind, which only an AIRMET has.

    Parameters
    ----------
    ir : dict
        AIRMET intermediate representation being filled.
    reader : TacReader
        AIRMET body text.
    """
    visibility = reader.take(_SURFACE_VISIBILITY)
    if visibility is not None:
        ir["surface_visibility"] = {
            "metres": int(visibility.group("vis")),
            "causes": re.findall(r"\w+", visibility.group("cause").upper()),
        }
    cloud = reader.take(_CLOUD_LAYER)
    if cloud is not None:
        ir["cloud_layer"] = {
            "base": None if cloud.group("surface") else int(cloud.group("base")),
            "top": int(cloud.group("top")),
            "unit": cloud.group("unit").upper(),
            "above": cloud.group("above") is not None,
        }
    wind = reader.take(_SURFACE_WIND)
    if wind is not None:
        ir["surface_wind"] = {
            "degrees": int(wind.group("dir")),
            "speed": int(wind.group("spd")),
            "unit": wind.group("unit").upper(),
        }


__all__ = ["apply_airmet_surface", "apply_levels", "apply_motion"]
