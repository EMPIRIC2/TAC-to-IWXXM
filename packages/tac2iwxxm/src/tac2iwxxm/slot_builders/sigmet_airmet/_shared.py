"""SIGMET / AIRMET TAC → IR parsers (F6.d annex3 path)."""

from __future__ import annotations

# Imports/constants consumed by exec'd part bodies.
import math
import re
from functools import cache
from typing import Any, cast

from tac2iwxxm.geometry.reference_point import UnknownVOR, parse_vor_reference_geometry
from tac2iwxxm.slot_builders.sigmet_body import (
    direction_midpoint,
    flight_information_region_name,
    unwrap_wrapped_coordinates,
    use_volcanic_ash_locations,
    without_cancellation_remark,
    without_usage_marker,
)
from tac2iwxxm.unread_text import TacReader

_SIGMET = re.compile(
    r"^(?:(?P<fir>[A-Z]{4})(?:\s+(?P<fir_extra>(?:[A-Z]{4}\s+)+))?\s*)?"
    r"SIGMET\s+"
    r"(?P<seq>(?:[A-Z]+\s+\d+|[A-Z]?\d+))\s+VALID\s+"
    r"(?P<from>\d{6})/(?P<to>\d{6})\s+(?P<mwo>[A-Z]{4})\s*-\s*(?P<body>.*)$",
    re.DOTALL | re.IGNORECASE,
)

_BODY_FIR = re.compile(r"\b(?P<fir>[A-Z]{4})\b(?=\s+\S+\s+FIR\b)", re.IGNORECASE)

_AIRMET = re.compile(
    r"^(?P<fir>[A-Z]{4})\s+AIRMET\s+"
    r"(?P<seq>(?:[A-Z]+\s+\d+|[A-Z]?\d+))\s+VALID\s+"
    r"(?P<from>\d{6})/(?P<to>\d{6})\s+(?P<mwo>[A-Z]{4})\s*-\s*(?P<body>.*)$",
    re.DOTALL | re.IGNORECASE,
)

_CNL = re.compile(
    r"\bCNL\s+(?:SIGMET|AIRMET)\s+(?P<cnl_seq>(?:[A-Z]+\s+\d+|[A-Z]?\d+))\s+"
    r"(?:VALID\s+)?"
    r"(?P<cnl_from>\d{6})/(?P<cnl_to>\d{6})\b",
    re.IGNORECASE | re.DOTALL,
)

_CNL_INCOMPLETE = re.compile(
    r"\bCNL\s+(?:SIGMET|AIRMET)\s+(?:[A-Z]+\s+\d+|[A-Z]?\d+)\b",
    re.IGNORECASE,
)

# US product identifier in front of the report, on its own line or not.
_AWIPS_ID = re.compile(r"^\s*WST[A-Z0-9]{3}\s+(?=[A-Z]{4}\s+SIGMET\b)", re.IGNORECASE)

_SIGA0_LINE = re.compile(r"^SIGA0[A-Z0-9]*\s*$", re.IGNORECASE)

_AHL_PREFIX = re.compile(
    r"^(?P<tt>[A-Z]{2})(?P<aa>[A-Z]{2})(?P<ii>(?=[A-Z0-9]*\d)[A-Z0-9]{2})\s+"
    r"(?P<cccc>[A-Z]{4})\s+(?P<yygggg>\d{6})"
    r"(?:\s+(?P<bbb>[A-Z]{1,3}))?\s*\n",
)

# Trailing period after KT/KMH is common on US oceanic (KKCI) bulletins.
# Area cues that must produce geometry (or quarantine). OF-LINE / FIR-wide are separate.
_INCOMPLETE_AREA_CUE = re.compile(r"\b(?:WI|FROM|PSN)\b", re.IGNORECASE)

_LINE_SIDE_OFFSET_DEG = 0.05

# Hazard of a United States convective SIGMET, such as ``AREA TS`` or ``LINE SEV EMBD TS``.
_CONVECTIVE_HAZARD = re.compile(
    r"\b(?P<shape>AREA|LINE|ISOL)\s+(?P<kind>(?:(?:SEV|EMBD)\s+){0,2})TS\b",
    re.IGNORECASE,
)

_CONVECTIVE_MOTION = re.compile(r"\bMOV\s+FROM\s+(?P<dir>\d{3})(?P<spd>\d{2,3})KT\b", re.IGNORECASE)

# Words that end the area of a convective SIGMET.
_CONVECTIVE_AREA_END = re.compile(r"\b(?:DVLPG|INTSF|DMSHG|AREA|LINE|ISOL)\b", re.IGNORECASE)

_CONVECTIVE_SIGMET = re.compile(
    r"^(?:SIG(?!MET)[A-Z0-9]*\s+)?"
    r"(?:(?P<unit>(?!SIG)[A-Z]{4})\s+(?:WST\s+\d{6}\s+)?)?"
    r"CONVECTIVE\s+SIGMET\s+(?P<tag>\S+)\s+"
    r"VALID\s+UNTIL\s+(?P<until>\d{4,6})Z\s+(?P<states>.+?)\s+FROM\s+(?P<body>.*)$",
    re.DOTALL | re.IGNORECASE,
)

# US domestic non-convective WS (FMH / WSUS): phonetic series + VALID UNTIL (Z optional).
# Example: ``BOSQ WS 270354 SIGMET QUEBEC 5 VALID UNTIL 270754 NH … FROM …``.
_US_DOMESTIC_WS_SIGMET = re.compile(
    r"^(?:(?P<unit>(?!SIG|CON)[A-Z]{4})\s+WS\s+(?P<issue>\d{6})\s+)?"
    r"SIGMET\s+(?P<seq>(?:[A-Z]+\s+\d+|[A-Z]?\d+))\s+"
    r"VALID\s+UNTIL\s+(?P<until>\d{4,6})Z?\s+"
    r"(?P<states>.+?)\s+FROM\s+(?P<body>.*)$",
    re.DOTALL | re.IGNORECASE,
)

# Hazard lead-in after the closed FROM ring on domestic WS bodies.
_US_DOMESTIC_WS_HAZARD_SPLIT = re.compile(
    r"\b(?:OCNL|ISOL|OBSC|EMBD|FRQ|SQL|SEV|HVY|RDOACT|TC|VA|MOD)\b",
    re.IGNORECASE,
)

_US_DOMESTIC_WS_BLW = re.compile(r"\bBLW\s+(?:FL)?(?P<fl>\d{2,3})\b", re.IGNORECASE)

_NWS_HAZARD_IFR = "http://nws.weather.gov/codes/NWSI10-811/HazardTypes/IFR"

_NWS_SIGMET_HAZARD = "https://codes.nws.noaa.gov/NWSI-10-811/SIGMETWeatherPhenomena/{code}"

_SE_BOX = re.compile(
    r"\bS OF N(?P<lat>\d{1,2})\s+AND E OF W(?P<lon>\d{1,3})\b",
    re.IGNORECASE,
)

_N_OF_S = re.compile(r"\bN OF S(?P<lat>\d{1,2})\b", re.IGNORECASE)

_NO_VA_EXP = re.compile(r"\bNO\s+VA\s+EXP\b", re.IGNORECASE)

_SIG_PHENOMENA = (
    ("OBSC TSGR", "OBSC_TSGR"),
    ("EMBD TSGR", "EMBD_TSGR"),
    ("FRQ TSGR", "FRQ_TSGR"),
    ("SQL TSGR", "SQL_TSGR"),
    ("OBSC TS", "OBSC_TS"),
    ("EMBD TS", "EMBD_TS"),
    ("FRQ TS", "FRQ_TS"),
    ("SQL TS", "SQL_TS"),
    ("OCNL TSGR", "OCNL_TSGR"),
    ("ISOL TSGR", "ISOL_TSGR"),
    ("OCNL TS", "OCNL_TS"),
    ("ISOL TS", "ISOL_TS"),
    ("SEV TURB", "SEV_TURB"),
    ("SEV ICE (FZRA)", "SEV_ICE_FZRA"),
    ("SEV ICE", "SEV_ICE"),
    ("SEV MTW", "SEV_MTW"),
    ("HVY DS", "HVY_DS"),
    ("HVY SS", "HVY_SS"),
    ("RDOACT CLD", "RDOACT_CLD"),
    ("TC", "TC"),
    ("VA", "VA"),
    ("TS", "TS"),
)

_AIR_PHENOMENA = (
    ("ISOL TSGR", "ISOL_TSGR"),
    ("OCNL TSGR", "OCNL_TSGR"),
    ("FRQ TSGR", "FRQ_TSGR"),
    ("ISOL TS", "ISOL_TS"),
    ("OCNL TS", "OCNL_TS"),
    ("FRQ TS", "FRQ_TS"),
    ("MOD ICE", "MOD_ICE"),
    ("MOD TURB", "MOD_TURB"),
    ("MOD MTW", "MOD_MTW"),
    ("MT OBSC", "MT_OBSC"),
    ("MTN OBSC", "MT_OBSC"),
    ("SFC WSPD", "SFC_WIND"),
    ("SFC WIND", "SFC_WIND"),
    ("IFR", "SFC_VIS"),
    ("MTW", "MTW"),
    ("SFC VIS", "SFC_VIS"),
    ("BKN CLD", "BKN_CLD"),
    ("OVC CLD", "OVC_CLD"),
    ("ISOL CB", "ISOL_CB"),
    ("OCNL CB", "OCNL_CB"),
    ("FRQ CB", "FRQ_CB"),
    ("ISOL TCU", "ISOL_TCU"),
    ("OCNL TCU", "OCNL_TCU"),
    ("FRQ TCU", "FRQ_TCU"),
    ("TS", "TS"),
)

_CA_GFA_PHENOMENA = (
    ("FRQ TCU ISOL TSGR", "FRQ_TCU_ISOL_TSGR"),
    ("FRQ TCU ISOL TS", "FRQ_TCU_ISOL_TS"),
    ("OCNL TCU ISOL TSGR", "OCNL_TCU_ISOL_TSGR"),
    ("OCNL TCU ISOL TS", "OCNL_TCU_ISOL_TS"),
    ("SFC VIS AND OVC CLD", "SFC_VIS_and_OVC_CLD"),
    ("SFC VIS AND BKN CLD", "SFC_VIS_and_BKN_CLD"),
)

_GFA_CHART = re.compile(r"\bRMK\s+(GFACN\d+)\b", re.IGNORECASE)

_GFA_SFC_VIS_SM = re.compile(r"\b(?P<vis>\d{1,2})SM\b")

_GFA_SFC_VIS_M = re.compile(r"\b(?P<vis>\d{4})M\b")

_GFA_CLOUD_BASE = re.compile(r"\b(?:BKN|OVC)(?P<base>\d{3})\b")

_DIR_DEG = {
    "N": 0,
    "NNE": 22.5,
    "NE": 45,
    "ENE": 67.5,
    "E": 90,
    "ESE": 112.5,
    "SE": 135,
    "SSE": 157.5,
    "S": 180,
    "SSW": 202.5,
    "SW": 225,
    "WSW": 247.5,
    "W": 270,
    "WNW": 292.5,
    "NW": 315,
    "NNW": 337.5,
}

_INTENSITY = {
    "WKN": "WEAKEN",
    "DECR": "WEAKEN",
    "INTSF": "INTENSIFY",
    "NC": "NO_CHANGE",
}

_OTLK_VALID = re.compile(
    r"\bOTLK\s+VALID\s+(?P<from>\d{4})[-/](?P<to>\d{4})Z?",
    re.IGNORECASE,
)

_AIR_AREA_BOUNDARY = re.compile(
    r"\s+AND\s+(?=(?:MOD|ISOL|OCNL|FRQ|MT|MTN|IFR)\s+)",
    re.IGNORECASE,
)

_CONUS_AIRMET = re.compile(
    r"^(?:W[A-Z]{3}\d{2}\s+(?P<wmo_cccc>[A-Z]{4})\s+(?P<wmo_time>\d{6})\s+)?"
    r"(?:(?P<faa_zone>[A-Z]{4})\s+WA\s+(?P<issue>\d{6})\s+)?"
    r"AIRMET\s+(?P<series>[A-Z]+)\s+(?:UPDT|UPDATE)\s+(?P<upd>\d+)\s+"
    r"FOR\s+(?P<for_text>.+?)\s+VALID\s+UNTIL\s+(?P<until>\d{4,6})\s+(?P<body>.*)$",
    re.IGNORECASE | re.DOTALL,
)

_FRZLVL_SECTION = re.compile(r"\bFRZLVL\.\.\.", re.IGNORECASE)

_FRZLVL_RANGING = re.compile(
    r"FRZLVL\.\.\.RANGING FROM (?P<from>SFC|\d{3})-(?P<to>\d{3})\s+ACRS AREA",
    re.IGNORECASE,
)

# Points up to the next freezing level or the end of the text.
_FRZLVL_BOUNDARY = r"(?P<boundary>[A-Z0-9][A-Z0-9\s\-]*?)(?=\s+(?:\d{3}|SFC)\s+ALG|\s+MULT\s+FRZLVL|\s*\.|\s*=|$)"

_MULT_FRZLVL = re.compile(
    rf"MULT FRZLVL (?P<lo>\d{{3}})-(?P<hi>\d{{3}})(?:\s+BOUNDED\s+BY\s+{_FRZLVL_BOUNDARY})?", re.IGNORECASE
)

_FRZLVL_ALG = re.compile(rf"(?P<alt>SFC|\d{{3}})\s+ALG\s+{_FRZLVL_BOUNDARY}", re.IGNORECASE)

_FRZLVL_BAND = re.compile(r"\bBTN\s+FRZLVL\s+(?P<rest>AND\s+FL\s?(?P<fl>\d{2,3}))\b", re.IGNORECASE)

_INLINE_FRZLVL = re.compile(r"\bFRZLVL\s+(?P<lo>\d{3})-(?P<hi>\d{3})\b", re.IGNORECASE)

_CONUS_AIR_LEAD = re.compile(r"^AIRMET\s+[A-Z]+\.\.\.", re.IGNORECASE)

# --- groups of a hazard body, read in turn from a TacReader ---

_SIDE = "NNE|ENE|ESE|SSE|SSW|WSW|WNW|NNW|NE|SE|SW|NW|N|E|S|W"

_POINT_TEXT = (
    r"(?P<lat_hemi>[NS])(?P<lat_deg>\d{2})(?:(?P<lat_min>\d{2})(?P<lat_sec>\d{2})?)?\s*"
    r"(?P<lon_hemi>[EW])(?P<lon_deg>\d{3})(?:(?P<lon_min>\d{2})(?P<lon_sec>\d{2})?)?\b"
)

_ANY_POINT = re.sub(r"\?P<\w+>", "?:", _POINT_TEXT)

_POINT = re.compile(rf"\b{_POINT_TEXT}", re.IGNORECASE)

# Read as one ring without ``WI``: three or more points joined by hyphens.
_BARE_RING = re.compile(rf"(?P<body>\b{_ANY_POINT}(?:\s*-\s*{_ANY_POINT}){{2,}})", re.IGNORECASE)

_WI_BLOCK = re.compile(r"\bWI\b(?P<body>[^\x00=]*)", re.IGNORECASE)

_WI_RADIUS = re.compile(
    rf"\bWI\s+(?P<radius>\d+)\s*(?P<unit>NM|KM)\s+OF\s+(?:(?:THE\s+)?TC\s+CENT(?:RE|ER)\b|{_POINT_TEXT})",
    re.IGNORECASE,
)

_LINE_CLAUSE = re.compile(
    rf"(?:\b(?P<side>{_SIDE})\s+OF\s+|\bWI\s+(?P<each_side>\d+)\s*(?P<each_unit>NM|KM)\s+OF\s+"
    r"|\b(?P<width>\d+)\s*(?P<unit>NM|KM)\s+WID\s+)?\bLINE\b"
    rf"(?P<body>(?:(?:\s+BTN)?\s+{_ANY_POINT}(?:\s*-\s*{_ANY_POINT})*)?)",
    re.IGNORECASE,
)

_BOX_SIDE = re.compile(
    r"\b(?P<side>[NSEW])\s+OF\s+(?P<hemi>[NSEW])(?P<deg>\d{2,3}?)(?P<min>\d{2})?\b(?!\s+[EW]\d)",
    re.IGNORECASE,
)

_TC_NAME = re.compile(r"\bTC\s+(?!(?:PSN|CENT(?:RE|ER)|CB|OBS|FCST)\b)(?P<name>[A-Z][A-Z0-9-]*)\b", re.IGNORECASE)

# A cyclone with no name: ``OF TC CENTRE N1725 E13700``.
_TC_CENTRE_ONLY = re.compile(r"\bOF\s+(?=TC\s+CENT(?:RE|ER)\s+[NS]\d)", re.IGNORECASE)

_TC_PSN = re.compile(rf"(?:\bTC\s+CENT(?:RE|ER)\s+)?(?:\bPSN\s+)?\b{_POINT_TEXT}", re.IGNORECASE)

_VA_ERUPTION = re.compile(rf"\bVA\s+ERUPTION\s+(?P<name>[^\x00=]+?)\s+PSN\s+{_POINT_TEXT}", re.IGNORECASE)

_VA_AREA_BOUNDARY = re.compile(r"\s+AND\s+(?=(?:VA\s+CLD\s+)?OBS\b)", re.IGNORECASE)

_CNL_FIR_MOVED = re.compile(
    r"\b(?:VA\s+CLD\s+)?(?:AND|MOV)\s+TO\s+(?:FIR(?:\s+(?P<fir>[A-Z]{4}))?|(?P<fir_first>[A-Z]{4})\s+FIR)\b",
    re.IGNORECASE,
)

# Trailing period after KT/KMH is common on US oceanic (KKCI) bulletins.
_MOV = re.compile(
    rf"\bMOV\s+(?P<dir>{_SIDE})(?:\s*-\s*(?P<dir2>{_SIDE}))?\b"
    r"(?:\s+(?P<spd>\d+)\s*(?P<unit>KT|KM/?H|MPS)\b)?",
    re.IGNORECASE,
)

_HAZARD_TIME = re.compile(
    r"\b(?P<kind>OBS|FCST)\s+(?:AT\s+)?(?P<day>\d{2})?(?P<hhmm>(?:[01]\d|2[0-3])[0-5]\d)Z(?!\w)",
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

# A report ends at ``=``. When that is missing, the next heading ends it.
_REPORT_END = re.compile(
    r"=|\b[A-Z]{4}\d{2}\s+[A-Z]{4}\s+\d{6}\b|\b(?:[A-Z]{4}\s+)+(?:SIGMET|AIRMET)\s+(?:[A-Z]+\s+)?\w+\s+VALID\b",
    re.IGNORECASE,
)

_REGION = re.compile(r"^\s*(?:[A-Z]{4}\s+)?(?:[A-Z]{2,}\s+){1,4}?FIR(?:/UIR)?\b", re.IGNORECASE)

# Words that carry no value of their own once the groups around them are read.
_JOINING = re.compile(r"AND|WI|OF|AT|OBS|FCST|VA|CLD|ASH|TOP|LINE|EXER(?:CISE)?", re.IGNORECASE)

_JOINING_TC = re.compile(rf"{_JOINING.pattern}|CB|TC|CENT(?:RE|ER)|PSN", re.IGNORECASE)

# What one area of a report needs from the whole report.
_AREA_CONTEXT = ("phenomenon", "product", "valid_from_hour", "valid_from_minute", "volcano")
