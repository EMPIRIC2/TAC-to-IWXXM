"""Read the present and recent weather."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.recent_weather import accept_recent_code
from tac2iwxxm.unread_text import TacReader
from tac2iwxxm.weather_codes import PRESENT_WEATHER_CODES

_MAX_WEATHER_CODES = 3
_RECENT_BODY = re.compile(r"(?<![\w/])RE(?P<wx>[A-Z]{2,8}|//)(?![\w/])")


_WX_TOKEN = re.compile(
    r"(?<![A-Z0-9/])(?P<wx>//|"
    r"(?:\+|-|VC)?"
    r"(?:MI|PR|BC|DR|BL|SH|TS|FZ)?"
    r"(?:DZ|RA|SN|SG|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PY|PO|SQ|FC|SS|DS|TS)+"
    r"|VCSH"
    r")(?![A-Z0-9/])"
)


def read_weather(reader: TacReader) -> list[str]:
    """
    Read the weather codes. The schema holds three, so any more stay unread.

    Parameters
    ----------
    reader : TacReader
        Text of the observation or of one trend.

    Returns
    -------
    list[str]
        Codes of the WMO list in text order.
    """
    found = [match for match in _WX_TOKEN.finditer(reader.text) if match.group("wx") in PRESENT_WEATHER_CODES]
    for match in found[:_MAX_WEATHER_CODES]:
        reader.mark(*match.span())
    return [match.group("wx") for match in found[:_MAX_WEATHER_CODES]]


def read_recent_weather(reader: TacReader, ir: dict[str, Any]) -> None:
    """
    Read the recent weather. The schema holds three codes, so any more stay unread.

    Parameters
    ----------
    reader : TacReader
        Text of the observation.
    ir : dict[str, Any]
        Observation that receives the codes.
    """
    found = [match for match in _RECENT_BODY.finditer(reader.text) if accept_recent_code(match.group("wx"))]
    codes = [match.group("wx") for match in found[:_MAX_WEATHER_CODES]]
    for match in found[:_MAX_WEATHER_CODES]:
        reader.mark(*match.span())
    if codes:
        ir["recent_weather"] = codes


__all__ = ["read_recent_weather", "read_weather"]
