"""TAF TAC → IR parser (F6.c annex3 path / F25 W3)."""

from __future__ import annotations

# Imports/constants consumed by exec'd part bodies.
import re
from typing import Any

from tac2iwxxm.bulletin import BulletinSplitError, parse_ahl
from tac2iwxxm.code_list_policy import resolve_national_href
from tac2iwxxm.slot_builders.metar_speci import parse_statute_mile_fraction
from tac2iwxxm.time_anchor import iso_stamp
from tac2iwxxm.unread_text import READ, TacReader
from tac2iwxxm.visibility_measure import (
    TAF_STATUTE_MILE_GROUP,
    prevailing_from_metre_group,
    prevailing_from_statute_miles,
)
from tac2iwxxm.weather_codes import PRESENT_WEATHER_CODES
from metar_shared.time_tokens import (
    find_taf_issue_time_hit,
    incomplete_issue_time_message,
)

_TAF = re.compile(
    r"^(?:TAF\s+)?(?:AMD\s+|COR\s+)?(?P<station>[A-Z][A-Z0-9]{3})\s+"
    r"(?P<issue>\d{6})Z\s+"
    r"(?:(?P<valid_from>\d{4})/(?P<valid_to>\d{4})\s+)?(?P<body>.*)$",
    re.DOTALL,
)

# The schema limits, taf.xsd and common.xsd.
_MAX_CLOUD_LAYERS = 4
_MAX_WEATHER_CODES = 3
_MAX_TEMPERATURE_PAIRS = 2

_WIND = re.compile(
    r"(?<![\w/])(?P<dir>\d{3}|VRB)(?P<above>P)?(?P<spd>\d{2,3})"
    r"(?:G(?P<gust_above>P)?(?P<gust>\d{2,3}))?(?P<uom>KT|MPS)\b"
)

_VIS_M = re.compile(r"(?<![\w/])(?P<vis>\d{4})(?![\w/])")

_VIS_SM = TAF_STATUTE_MILE_GROUP

_NCLWS = re.compile(r"\bWS(?P<height>\d{3})/(?P<dir>\d{3})(?P<spd>\d{2,3})KT\b")

_CLOUD = re.compile(r"(?<![\w/])(?P<amt>FEW|SCT|BKN|OVC)(?P<base>\d{3}|///)(?P<ctype>CB|TCU)?(?![\w/])")

_NSC = re.compile(r"\bNSC\b")

_NCD = re.compile(r"\bNCD\b")

_SKC_CLR = re.compile(r"\b(?:SKC|CLR)\b")

_VV = re.compile(r"\bVV(?P<vv>\d{3}|///)(?![A-Z0-9/])")

_ALT_INHG = re.compile(r"\bA(?P<alt>\d{4})\b")

_NIL = re.compile(r"\bNIL\b")

_CNL = re.compile(r"\bCNL\b")

_CAVOK = re.compile(r"\bC(?:AVOK|\s+A\s+V\s+O\s+K)\b")

_NSW = re.compile(r"\bNSW\b")

_ICE_CRYSTALS = re.compile(r"(?<![\w/+-])IC(?![\w/])")

_TX = re.compile(r"\bTX(?P<value>M?\d{2})/(?P<ddhh>\d{4})Z?\b")

_TN = re.compile(r"\bTN(?P<value>M?\d{2})/(?P<ddhh>\d{4})Z?\b")

_REMARKS = re.compile(r"\bRMKS?\b")

# A report ends at ``=``. When that is missing, the next TAF heading ends it.
_REPORT_END = re.compile(r"=|\bTAF\s+(?:(?:AMD|COR)\s+)?[A-Z][A-Z0-9]{3}\s+\d{6}Z")

_CHANGE_HEADER = re.compile(
    r"(?:PROB(?P<pct>30|40)\b\s*)?(?P<kind>TEMPO|EMPO|BECMG|INTER)?\b"
    r"(?:\s*(?P<from>\d{4})/(?P<to>\d{4}))?\s*(?P<body>.*)$",
    re.DOTALL,
)

_FM = re.compile(
    r"\bFM(?P<stamp>\d{6})\s*(?P<body>.*)$",
    re.DOTALL,
)

_WX_TOKEN = re.compile(
    r"(?<![A-Z0-9/])(?P<wx>"
    r"(?:\+|-|VC)?"
    r"(?:MI|PR|BC|DR|BL|SH|TS|FZ)?"
    r"(?:DZ|RA|SN|SG|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PY|PO|SQ|FC|SS|DS|IC|TS)+"
    r"|VCSH"
    r")(?![A-Z0-9/])"
)

# Periods are optional so malformed Caribbean TEMPO/BECMG still delimit change
# groups (conditions must not collapse into base / prior BECMG).
_CHANGE_TOKEN = (
    r"(?:"
    r"(?:PROB(?:30|40)\s+)?(?:TEMPO|EMPO)(?:\s+\d{4}/\d{4})?"
    r"|BECMG(?:\s+\d{4}/\d{4})?"
    r"|INTER(?:\s+\d{4}/\d{4})?"
    r"|FM\d{6}"
    r"|PROB(?:30|40)(?:\s+\d{4}/\d{4})?"
    r")"
)

_CHANGE_GROUP = re.compile(
    rf"\b{_CHANGE_TOKEN}\b.*?(?=\b{_CHANGE_TOKEN}\b|$)",
    re.DOTALL,
)

_VIS_KM = re.compile(r"\b(?P<vis>\d{1,3})KM\b")

_TAF3_MARKER = re.compile(r"\bTAF3(?:\s+VALID\s+TL\s+\d{6})?\b")

_RMK_T_SERIES = re.compile(r"\bT\s+((?:M?\d{2}\s+)+M?\d{2})\b")

_RMK_Q_SERIES = re.compile(r"\bQ\s+((?:\d{4}\s+)+\d{4})\b")

_NZ_2000FT_WIND = re.compile(r"\b2000FT\s+WIND\s+(?P<dir>\d{3}|VRB)(?P<spd>\d{2,3})(?:G(?P<gust>\d{2,3}))?KT\b")

_NZ_QNH_MNM_MAX = re.compile(r"\bQNH\s+MNM\s+(?P<mnm>\d{4})\s+MAX\s+(?P<max>\d{4})\b")

_CODE_CA_PRESENT_FORECAST_WEATHER = "https://dd.weather.gc.ca/today/aviation/iwxxm/code-ca/present_and_forecast_weather"
