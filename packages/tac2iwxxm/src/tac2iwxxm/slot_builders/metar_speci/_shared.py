"""METAR/SPECI TAC → IR parser (F6.a annex3 path)."""

from __future__ import annotations

# Imports/constants consumed by exec'd part bodies.
import re
from datetime import date, timedelta
from typing import Any

from tac2iwxxm.recent_weather import accept_recent_code
from tac2iwxxm.unread_text import READ, TacReader
from tac2iwxxm.visibility_measure import (
    METAR_STATUTE_MILE_GROUP,
    prevailing_from_kilometres,
    prevailing_from_metre_group,
    prevailing_from_statute_miles,
)
from tac2iwxxm.weather_codes import PRESENT_WEATHER_CODES

_OBS_KEYWORD = re.compile(r"(?<![A-Za-z])(?:LWIS|SAWR|METAR|SPECI)\b", re.IGNORECASE)

_OTHER_PRODUCT = re.compile(
    r"(?im)^[ \t]*(?:TAF\b|(?:[A-Za-z]{4}[ \t]+)?(?:SIGMET|AIRMET)\b|VONA\b|"
    r"VA[ \t]+ADVISORY\b|TC[ \t]+ADVISORY\b|SWX[ \t]+ADVISORY\b)"
)

_REPORT_START = re.compile(r"\b(?:LWIS|SAWR|METAR|SPECI)\s+(?:COR\s+)?[A-Z][A-Z0-9]{3}\s+\d{6}Z\b")

_REPORT = re.compile(
    r"^(?P<rtype>LWIS|SAWR|METAR|SPECI)\s+(?:(?P<cor_pre>COR)\s+)?(?P<station>[A-Z][A-Z0-9]{3})\s+"
    r"(?P<ddhhmm>\d{6})Z\b(?P<body>.*)$",
    re.DOTALL,
)

# The schema limits, metarSpeci.xsd.
_MAX_CLOUD_LAYERS = 4
_MAX_WEATHER_CODES = 3

# In every group below, a solidus means that the value was not observed.
_WIND = re.compile(
    r"(?<![\w/])(?P<dir>\d{3}|VRB|///)(?P<above>P)?(?P<spd>\d{2,3}|//)"
    r"(?:G(?P<gust_above>P)?(?P<gust>\d{2,3}))?(?P<uom>KT|MPS)\b"
)

_WIND_SECTOR = re.compile(r"(?<![\w/])(?P<ccw>\d{3})V(?P<cw>\d{3})(?![\w/])")

_CAVOK = re.compile(r"\bCAVOK\b")

_VIS_SM = METAR_STATUTE_MILE_GROUP

# Regional / non-Annex-3 kilometre form (e.g. Papua New Guinea ``10KM``) → metres.
_VIS_KM = re.compile(r"(?<![\w/])(?P<vis>\d{1,3})KM(?![\w/])")

_VIS_M = re.compile(r"(?<![\w/])(?P<vis>\d{4})(?=NDV\b|(?![\w/]))")

_VIS_MIN = re.compile(r"(?<![\w/])(?P<vis>\d{4})(?P<dir>N|NE|E|SE|S|SW|W|NW)(?![\w/])")

_VIS_NOT_OBS = re.compile(r"(?<![\w/])////(?:SM)?(?![\w/])")

_TEMPERATURE = re.compile(r"(?<![\w/])(?:(?P<temp>M?\d{2})/(?P<dew>M?\d{2}|//)?|///(?P<dew_only>M?\d{2}|//))(?![\w/])")

_ALT_INHG = re.compile(r"(?<![\w/])A(?P<alt>\d{4})(?![\w/])")

_QNH_HPA = re.compile(r"(?<![\w/])Q(?P<qnh>\d{3,4})(?![\w/])")

_QNH_NOT_OBS = re.compile(r"(?<![\w/])[AQ]////(?![\w/])")

_CLOUD = re.compile(r"(?<![\w/])(?P<amt>FEW|SCT|BKN|OVC|///)(?P<base>\d{3}|///)(?P<ctype>CB|TCU|///)?(?![\w/])")

_VV = re.compile(r"(?<![\w/])VV(?P<vv>\d{3}|///)(?![\w/])")

_NSC = re.compile(r"\bNSC\b")

_NCD = re.compile(r"\bNCD\b")

_SKC_CLR = re.compile(r"\b(?:SKC|CLR)\b")

_RVR = re.compile(
    r"(?<![\w/])R(?P<rwy>\d{2}[LCR]?)/(?:/{3,4}|(?P<op>[PM])?(?P<val>\d{4})(?:V(?P<max_op>[PM])?(?P<max>\d{4}))?"
    r"(?:(?P<tend>[UDN])(?P<ft>FT)?|(?P<ft_ca>FT)(?:/?(?P<tend_ca>[UDN]))?)?)(?![\w/])"
)

_WEATHER_NOT_OBS = re.compile(r"(?<![\w/])//(?![\w/])")

_NSW = re.compile(r"\bNSW\b")

_RECENT_BODY = re.compile(r"(?<![\w/])RE(?P<wx>[A-Z]{2,8}|//)(?![\w/])")

_WIND_SHEAR = re.compile(r"\bWS\s+(?:(?P<all>ALL\s+RWYS?)|(?:RWY|R)(?P<rwy>\d{2}[LCR]?))(?![\w/])")

_SEA = re.compile(r"(?<![\w/])W(?P<temp>M?\d{2}|//)/(?:S(?P<state>\d|/)|H(?P<height>\d{1,3}|///))(?![\w/])")

_NIL = re.compile(r"\s*(?:AUTO\s+)?NIL\b")

_AUTO = re.compile(r"\bAUTO\b")

_COR_AFTER_TIME = re.compile(r"^\s*COR\b")

# A report ends at ``=``. When that is missing, the next report heading ends it.
_REPORT_END = re.compile(r"=|\b(?:LWIS|SAWR|METAR|SPECI|TAF)\s+(?:(?:COR|AMD)\s+)?[A-Z][A-Z0-9]{3}\s+\d{6}Z")

# ``INTER`` and ``PROB`` groups have no place in a METAR trend, but they do end the observation.
_TREND_KIND = r"\b(?:BECMG|TEMPO|NOSIG|NOISG|INTER|PROB\d{2})\b"

_TREND_GROUP = re.compile(rf"(?P<kind>{_TREND_KIND})(?P<body>.*?)(?={_TREND_KIND}|$)", re.DOTALL)

_TREND_TIME = re.compile(r"\b(?P<which>FM|TL|AT)(?P<hhmm>\d{4})\b")

_BARE_OBS = re.compile(r"(?:COR\s+)?[A-Z][A-Z0-9]{3}\s+\d{6}Z\b")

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

_WX_TOKEN = re.compile(
    r"(?<![A-Z0-9/])(?P<wx>//|"
    r"(?:\+|-|VC)?"
    r"(?:MI|PR|BC|DR|BL|SH|TS|FZ)?"
    r"(?:DZ|RA|SN|SG|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PY|PO|SQ|FC|SS|DS|TS)+"
    r"|VCSH"
    r")(?![A-Z0-9/])"
)

# ICAO RMK plus national RMKS marker alias (CMO / Caribbean practice).
_RMK = re.compile(r"\bRMKS?\b")
