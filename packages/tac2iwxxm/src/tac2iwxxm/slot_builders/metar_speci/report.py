"""Read a whole METAR or SPECI."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.slot_builders.metar_speci.clouds import note_cloud_details, read_sky
from tac2iwxxm.slot_builders.metar_speci.patterns import CAVOK, TREND_GROUP
from tac2iwxxm.slot_builders.metar_speci.report_text import (
    find_report,
    fold_observation_case,
    note_unread,
    product_matches_report_type,
    remark_marker,
)
from tac2iwxxm.slot_builders.metar_speci.temperature_pressure import read_pressure, read_sea, read_temperatures
from tac2iwxxm.slot_builders.metar_speci.trends import parse_trends
from tac2iwxxm.slot_builders.metar_speci.visibility import assign_metres, read_rvr, read_visibility
from tac2iwxxm.slot_builders.metar_speci.weather import read_recent_weather, read_weather
from tac2iwxxm.slot_builders.metar_speci.wind import read_wind, read_wind_shear
from tac2iwxxm.unread_text import TacReader

_WIND_SECTOR = re.compile(r"(?<![\w/])(?P<ccw>\d{3})V(?P<cw>\d{3})(?![\w/])")
_WEATHER_NOT_OBS = re.compile(r"(?<![\w/])//(?![\w/])")
_NIL = re.compile(r"\s*(?:AUTO\s+)?NIL\b")
_AUTO = re.compile(r"\bAUTO\b")
_COR_AFTER_TIME = re.compile(r"^\s*COR\b")


def parse_metar_speci(tac: str, *, product: str) -> dict[str, Any]:
    """
    Parse a single METAR/SPECI TAC report into a versioned IR dict.

    Parameters
    ----------
    tac : str
        TAC text (optional AHL line ignored; first METAR/SPECI…= used).

    product : str
        Expected ``METAR`` or ``SPECI``.

    Returns
    -------
    dict[str, Any]
        Intermediate representation for annex3 XML emission and M-field.

    Raises
    ------
    ValueError
        When the TAC cannot be decoded.
    """
    match, following = find_report(fold_observation_case(tac).strip(), product.upper())
    rtype = match.group("rtype")
    if not product_matches_report_type(product, rtype):
        raise ValueError(f"product mismatch: expected {product}, found {rtype}")
    body, marker, remarks = match.group("body").partition(remark_marker(match.group("body")))
    observation = TREND_GROUP.search(body)
    split = len(body) if observation is None else observation.start()
    reader, trends = TacReader(body[:split]), body[split:]
    corrected = reader.take(_COR_AFTER_TIME) is not None or match.group("cor_pre") is not None

    ddhhmm = match.group("ddhhmm")
    ir: dict[str, Any] = {
        "station": match.group("station"),
        "report_type": rtype,
        "day": int(ddhhmm[0:2]),
        "hour": int(ddhhmm[2:4]),
        "minute": int(ddhhmm[4:6]),
        "nil": reader.take(_NIL) is not None,
        "correction": corrected,
        "auto": "AUTO" in body.split() or rtype == "LWIS",
    }
    if rtype == "LWIS":
        ir["ca_minimal_observation"] = True
    if ir["nil"]:
        note_unread(ir, trends)
    else:
        reader.take(_AUTO)
        _parse_observation(ir, reader, trends=trends, remarks=remarks)
        if rtype != "LWIS":
            parse_trends(ir, trends)
        else:
            note_unread(ir, trends)
        if marker:
            ir["remarks_present"] = True
    note_unread(ir, reader)
    note_unread(ir, following)
    return ir


def _parse_observation(ir: dict[str, Any], reader: TacReader, *, trends: str, remarks: str) -> None:
    """
    Read the observation, which is the text before the trends and the remarks.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed header that receives the observation.
    reader : TacReader
        Text of the observation.
    trends : str
        Text of the trends.
    remarks : str
        Text of the remarks.
    """
    if not read_wind(reader, ir):
        ir["wind_missing"] = True
    elif "wind_not_observable" not in ir:
        sector = reader.take(_WIND_SECTOR)
        if sector is not None:
            ir["wind_dir_ccw_deg"] = int(sector.group("ccw"))
            ir["wind_dir_cw_deg"] = int(sector.group("cw"))
    if ir.get("ca_minimal_observation"):
        read_temperatures(reader, ir)
        read_pressure(reader, ir, remarks=remarks)
        return
    if reader.take(CAVOK) is not None:
        ir["cavok"] = True
        assign_metres(ir, (10000, True))
    else:
        read_visibility(reader, ir, trends=trends)
        read_rvr(reader, ir)
        ir.update(read_sky(reader))
        weather = read_weather(reader)
        if weather:
            ir["present_weather"] = weather
        elif reader.take(_WEATHER_NOT_OBS) is not None:
            ir["present_weather_not_observable"] = True
    note_cloud_details(ir)
    read_temperatures(reader, ir)
    read_pressure(reader, ir, remarks=remarks)
    read_recent_weather(reader, ir)
    read_wind_shear(reader, ir)
    read_sea(reader, ir)


__all__ = ["parse_metar_speci"]
