"""Read the whole description of a hazard."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.slot_builders.sigmet_airmet.areas import read_geometry
from tac2iwxxm.slot_builders.sigmet_airmet.cancellation import read_cancellation
from tac2iwxxm.slot_builders.sigmet_airmet.forecast_position import forecast_position_start, read_forecast_position
from tac2iwxxm.slot_builders.sigmet_airmet.motion_levels import apply_airmet_surface, apply_levels, apply_motion
from tac2iwxxm.slot_builders.sigmet_airmet.patterns import HAZARD_TIME, NO_VA_EXP, POINT_TEXT
from tac2iwxxm.slot_builders.sigmet_airmet.phenomena import take_phenomenon
from tac2iwxxm.slot_builders.sigmet_airmet.points import point_lat_lon
from tac2iwxxm.slot_builders.sigmet_airmet.tropical_cyclone import read_tropical_cyclone
from tac2iwxxm.slot_builders.sigmet_body import use_volcanic_ash_locations
from tac2iwxxm.unread_text import TacReader

_INTENSITY = {
    "WKN": "WEAKEN",
    "DECR": "WEAKEN",
    "INTSF": "INTENSIFY",
    "NC": "NO_CHANGE",
}


_VA_ERUPTION = re.compile(rf"\bVA\s+ERUPTION\s+(?P<name>[^\x00=]+?)\s+PSN\s+{POINT_TEXT}", re.IGNORECASE)
_VA_AREA_BOUNDARY = re.compile(r"\s+AND\s+(?=(?:VA\s+CLD\s+)?OBS\b)", re.IGNORECASE)
_REGION = re.compile(r"^\s*(?:[A-Z]{4}\s+)?(?:[A-Z]{2,}\s+){1,4}?FIR(?:/UIR)?\b", re.IGNORECASE)


# Words that carry no value of their own once the groups around them are read.
_JOINING = re.compile(r"AND|WI|OF|AT|OBS|FCST|VA|CLD|ASH|TOP|LINE|EXER(?:CISE)?", re.IGNORECASE)


_JOINING_TC = re.compile(rf"{_JOINING.pattern}|CB|TC|CENT(?:RE|ER)|PSN", re.IGNORECASE)


# What one area of a report needs from the whole report.
_AREA_CONTEXT = ("phenomenon", "product", "valid_from_hour", "valid_from_minute", "volcano")


def read_hazard(ir: dict[str, Any], body: str) -> None:
    """
    Read a SIGMET or AIRMET body into ``ir``.

    Text that is not read is added to ``ir["unread"]``.

    Parameters
    ----------
    ir : dict[str, Any]
        Hazard intermediate representation being filled.

    body : str
        Text after the header.
    """
    reader = TacReader(body)
    reader.take(_REGION)
    if read_cancellation(ir, reader):
        ir["unread"] = reader.unread(_JOINING)
        return
    phenomenon = ir.get("phenomenon")
    is_va = phenomenon is not None and use_volcanic_ash_locations(str(phenomenon), body)
    volcano = reader.take(_VA_ERUPTION)
    if volcano is not None:
        lat, lon = point_lat_lon(volcano)
        ir["volcano"] = {"name": " ".join(volcano.group("name").upper().split()), "lat": lat, "lon": lon}
    apply_airmet_surface(ir, reader)
    take_phenomenon(reader, phenomenon)

    segments = _VA_AREA_BOUNDARY.split(reader.text) if is_va else [reader.text]
    joining = _JOINING_TC if phenomenon == "TC" else _JOINING
    unread: list[str] = []
    areas: list[dict[str, Any]] = []
    for segment in segments:
        area = {key: ir[key] for key in _AREA_CONTEXT if key in ir}
        unread.extend(_read_area(area, segment, joining))
        areas.append(area)
    ir["unread"] = unread
    ir["stationary"] = False
    ir.update(areas[0])
    locations = [
        {key: value for key, value in area.items() if key not in _AREA_CONTEXT}
        for area in areas
        if area.get("time_indicator") == "OBSERVATION"
        and "hazard_hhmm" in area
        and "geometry" in area
        and area["geometry"]["kind"] == "polygon"
    ]
    if is_va and len(locations) == len(areas):
        for location in locations:
            location["obs_hhmm"] = location.pop("hazard_hhmm")
            if "forecast_position" in location:
                location["forecast"] = location.pop("forecast_position")
        ir["locations"] = locations
    elif len(areas) > 1:
        # Only locations can hold more than one area.
        unread.extend(" ".join(segment.replace("\x00", " ").split()) for segment in segments[1:])


def _read_area(area: dict[str, Any], text: str, joining: re.Pattern[str]) -> list[str]:
    """
    Read one hazard area with its time, limits, movement and forecast position.

    Parameters
    ----------
    area : dict[str, Any]
        Area being filled. It starts with the phenomenon and the product.
    text : str
        Body text of the area, with the parts already read blanked out.
    joining : re.Pattern[str]
        Words with no value of their own.

    Returns
    -------
    list[str]
        Text that was not read.
    """
    cut = forecast_position_start(text)
    reader, later = TacReader(text[:cut]), TacReader(text[cut:])
    is_tc = area.get("phenomenon") == "TC"
    if is_tc:
        read_tropical_cyclone(area, reader)
    upper = reader.text.upper()
    area["intensity_change"] = "NO_CHANGE"
    for token, code in _INTENSITY.items():
        if re.search(rf"\b{token}\b", upper):
            area["intensity_change"] = code
            reader.take_all(re.compile(rf"\b{token}\b", re.IGNORECASE))
            break
    _read_time(area, reader)
    apply_levels(area, reader)
    if cut < len(text):
        read_forecast_position(area, later)
    # Rule SIGMET-7: a report has a forecast position or a movement, not both.
    if "forecast_position" not in area and "tropical_cyclone_forecast" not in area:
        if reader.take(re.compile(r"\bSTNR\b", re.IGNORECASE)) is not None:
            area["stationary"] = True
        apply_motion(area, reader)
    read_geometry(area, reader)
    if "geometry" not in area and reader.take(NO_VA_EXP) is not None:
        area["no_va_exp"] = True
    elif "geometry" not in area and "volcano" in area:
        volcano = area["volcano"]
        area["geometry"] = {"kind": "point", "lat": volcano["lat"], "lon": volcano["lon"]}
    return [*reader.unread(joining), *later.unread(joining)]


def _read_time(area: dict[str, Any], reader: TacReader) -> None:
    """
    Read ``OBS`` or ``FCST`` and its time.

    Parameters
    ----------
    area : dict[str, Any]
        Area being filled.
    reader : TacReader
        Body text of the area.
    """
    upper = reader.text.upper()
    if re.search(r"\bOBS\b", upper):
        area["time_indicator"] = "OBSERVATION"
    elif re.search(r"\bFCST\b", upper):
        area["time_indicator"] = "FORECAST"
    match = HAZARD_TIME.search(reader.text)
    if match is None:
        reader.take(re.compile(r"\b(?:OBS|FCST)\b", re.IGNORECASE))
        return
    indicator = "OBSERVATION" if match.group("kind").upper() == "OBS" else "FORECAST"
    if match.group("day") or indicator != area["time_indicator"]:
        return
    if area.get("product") == "AIRMET":
        # Rules AIRMET-5a and 5b: an observation is not after, and a forecast not before, the start of validity.
        if "valid_from_hour" not in area:
            return
        hhmm = int(match.group("hhmm"))
        start = area["valid_from_hour"] * 60 + area["valid_from_minute"]
        later = (hhmm // 100 * 60 + hhmm % 100 - start + 720) % 1440 - 720
        if later and (later > 0) == (indicator == "OBSERVATION"):
            return
    area["hazard_hhmm"] = match.group("hhmm")
    reader.mark(*match.span())


def collect_unread(ir: dict[str, Any], *, header: list[str]) -> None:
    """
    Gather the text that was left out of the whole report into ``ir["unread_lines"]``.

    Parameters
    ----------
    ir : dict[str, Any]
        Complete intermediate representation.
    header : list[str]
        Left-out text found outside the hazard bodies.
    """
    parts = [*header, *ir.pop("unread", [])]
    us_only_text = ir.setdefault("us_only_text", [])
    areas: list[dict[str, Any]] = [*ir.get("areas", [])[1:], ir.get("outlook") or {}]
    for area in areas:
        parts.extend(area.pop("unread", []))
        us_only_text.extend(area.pop("us_only_text", []))
    ir["unread_lines"] = [{"label": "", "text": text} for text in parts if text]


__all__ = ["collect_unread", "read_hazard"]
