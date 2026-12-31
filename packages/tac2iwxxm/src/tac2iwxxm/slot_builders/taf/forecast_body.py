"""Read the wind, visibility, weather and clouds of a forecast."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.slot_builders.metar_speci import parse_statute_mile_fraction
from tac2iwxxm.unread_text import TacReader
from tac2iwxxm.visibility_measure import (
    TAF_STATUTE_MILE_GROUP,
    prevailing_from_metre_group,
    prevailing_from_statute_miles,
)
from tac2iwxxm.weather_codes import PRESENT_WEATHER_CODES

# The schema limits, taf.xsd and common.xsd.
_MAX_CLOUD_LAYERS = 4


_MAX_WEATHER_CODES = 3


_WIND = re.compile(
    r"(?<![\w/])(?P<dir>\d{3}|VRB)(?P<above>P)?(?P<spd>\d{2,3})"
    r"(?:G(?P<gust_above>P)?(?P<gust>\d{2,3}))?(?P<uom>KT|MPS)\b"
)


_VIS_M = re.compile(r"(?<![\w/])(?P<vis>\d{4})(?![\w/])")
_VIS_SM = TAF_STATUTE_MILE_GROUP
_CLOUD = re.compile(r"(?<![\w/])(?P<amt>FEW|SCT|BKN|OVC)(?P<base>\d{3}|///)(?P<ctype>CB|TCU)?(?![\w/])")
_NSC = re.compile(r"\bNSC\b")
_NCD = re.compile(r"\bNCD\b")
_SKC_CLR = re.compile(r"\b(?:SKC|CLR)\b")
_VV = re.compile(r"\bVV(?P<vv>\d{3}|///)(?![A-Z0-9/])")
_CAVOK = re.compile(r"\bC(?:AVOK|\s+A\s+V\s+O\s+K)\b")
_NSW = re.compile(r"\bNSW\b")


_WX_TOKEN = re.compile(
    r"(?<![A-Z0-9/])(?P<wx>"
    r"(?:\+|-|VC)?"
    r"(?:MI|PR|BC|DR|BL|SH|TS|FZ)?"
    r"(?:DZ|RA|SN|SG|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PY|PO|SQ|FC|SS|DS|IC|TS)+"
    r"|VCSH"
    r")(?![A-Z0-9/])"
)


_VIS_KM = re.compile(r"\b(?P<vis>\d{1,3})KM\b")


def modifier_flags(joined: str) -> dict[str, bool]:
    """
    Say if a TAF is an amendment or a correction.

    Parameters
    ----------
    joined : str
        Text of the TAF on one line.

    Returns
    -------
    dict[str, bool]
        ``amendment`` and ``correction``.

    Examples
    --------
    >>> modifier_flags("TAF AMD TKPK 301200Z")
    {'amendment': True, 'correction': False}
    """
    upper = joined.upper()
    # "TAF AMD …" / "TAF COR …" (not station-embedded).
    return {
        "amendment": bool(re.search(r"\bTAF\s+AMD\b", upper)),
        "correction": bool(re.search(r"\bTAF\s+COR\b", upper)),
    }


def _parse_clouds(reader: TacReader) -> list[dict[str, Any]]:
    """
    Read the cloud layers. The schema holds four, so any more stay unread.

    Parameters
    ----------
    reader : TacReader
        Text of one forecast.

    Returns
    -------
    list[dict[str, Any]]
        Cloud layers.
    """
    layers: list[dict[str, Any]] = []
    while len(layers) < _MAX_CLOUD_LAYERS and (found := reader.take(_CLOUD)) is not None:
        layer: dict[str, Any] = {"amount": found.group("amt")}
        base = found.group("base")
        if base == "///":
            layer["base_not_observable"] = True
        else:
            layer["base_ft"] = int(base) * 100
        if found.group("ctype"):
            layer["cloud_type"] = found.group("ctype")
        layers.append(layer)
    return layers


def _parse_wind(reader: TacReader, target: dict[str, Any]) -> None:
    """
    Read the surface wind.

    Parameters
    ----------
    reader : TacReader
        Text of one forecast.
    target : dict[str, Any]
        Forecast that receives the wind.
    """
    wind = reader.take(_WIND)
    if wind is None:
        return
    target["wind_variable"] = wind.group("dir") == "VRB"
    if not target["wind_variable"]:
        target["wind_dir_deg"] = int(wind.group("dir"))
    unit, number = ("mps", float) if wind.group("uom") == "MPS" else ("kt", int)
    target[f"wind_speed_{unit}"] = number(wind.group("spd"))
    target["wind_speed_above"] = wind.group("above") is not None
    if wind.group("gust"):
        target[f"wind_gust_{unit}"] = number(wind.group("gust"))
        target["wind_gust_above"] = wind.group("gust_above") is not None


def _parse_wx(reader: TacReader) -> list[str]:
    """
    Read the weather codes. The schema holds three, so any more stay unread.

    Parameters
    ----------
    reader : TacReader
        Text of one forecast.

    Returns
    -------
    list[str]
        Codes of the WMO list, or ``NSW`` alone.
    """
    found = [match for match in _WX_TOKEN.finditer(reader.text) if match.group("wx") in PRESENT_WEATHER_CODES]
    if not found:
        return ["NSW"] if reader.take(_NSW) is not None else []
    for match in found[:_MAX_WEATHER_CODES]:
        reader.mark(*match.span())
    return [match.group("wx") for match in found[:_MAX_WEATHER_CODES]]


def _parse_visibility(reader: TacReader) -> dict[str, Any]:
    """
    Read the prevailing visibility in statute miles, kilometres or metres.

    Parameters
    ----------
    reader : TacReader
        Text of one forecast.

    Returns
    -------
    dict[str, Any]
        Visibility fields, or an empty mapping.
    """
    vis_sm = reader.take(_VIS_SM)
    if vis_sm is not None:
        sm = parse_statute_mile_fraction(vis_sm.group("vis"))
        whole = int(sm)
        out: dict[str, Any] = {"visibility_sm": whole if sm == whole else sm}
        if vis_sm.group("mod") == "P":
            return {**out, "visibility_above": True}
        metres, above = prevailing_from_statute_miles(sm)
        out["visibility_above"] = above
        if above or sm != whole:
            out["visibility_m"] = metres
        return out
    vis_km = reader.take(_VIS_KM)
    if vis_km is not None:
        km = int(vis_km.group("vis"))
        return {
            "visibility_km": km,
            "visibility_m": km * 1000,
            "visibility_above": km >= 10,
        }
    vis = reader.take(_VIS_M)
    if vis is None:
        return {}
    metres, above = prevailing_from_metre_group(int(vis.group("vis")))
    return {"visibility_m": metres, "visibility_above": above}


def _parse_sky(reader: TacReader) -> dict[str, Any]:
    """
    Read the one sky state that the schema can hold: ``NSC``, ``NCD``, ``VV``, clear sky or layers.

    Parameters
    ----------
    reader : TacReader
        Text of one forecast.

    Returns
    -------
    dict[str, Any]
        Cloud fields, or an empty mapping.
    """
    if reader.take(_NSC) is not None:
        return {"nsc": True}
    if reader.take(_NCD) is not None:
        return {"ncd": True}
    vv = reader.take(_VV)
    if vv is not None:
        token = vv.group("vv")
        if token == "///":
            return {"vertical_visibility_not_observable": True}
        return {"vertical_visibility_ft": int(token) * 100}
    if reader.take(_SKC_CLR) is not None:
        # CLR maps to CloudAmountReportedAtAerodrome/SKC (no CLR concept URI).
        return {"clouds": [{"amount": "SKC", "base_inapplicable": True}]}
    clouds = _parse_clouds(reader)
    return {"clouds": clouds} if clouds else {}


def parse_forecast_body(reader: TacReader) -> dict[str, Any]:
    """
    Read the conditions of a base forecast or of a change group.

    Parameters
    ----------
    reader : TacReader
        Text of one forecast. What stays unread has no place in the IWXXM.

    Returns
    -------
    dict[str, Any]
        Forecast fields.
    """
    out: dict[str, Any] = {}
    # TAF-7 asks for surfaceWind in the base forecast even when CAVOK is true.
    _parse_wind(reader, out)
    if reader.take(_CAVOK) is not None:
        out["cavok"] = True
        return out
    out.update(_parse_visibility(reader))
    out.update(_parse_sky(reader))
    weather = _parse_wx(reader)
    if weather:
        out["weather"] = weather
    return out


def note_unread(ir: dict[str, Any], text: str | TacReader) -> None:
    """
    Keep text that is not in the IWXXM, for the warning that quotes it.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed TAF that receives ``unread_lines``.
    text : str | TacReader
        Text of which nothing was read, or a reader that knows what was read.
    """
    reader = TacReader(text) if isinstance(text, str) else text
    lines = [{"label": "", "text": run} for run in reader.unread() if run]
    if lines:
        ir.setdefault("unread_lines", []).extend(lines)


__all__ = ["modifier_flags", "note_unread", "parse_forecast_body"]
