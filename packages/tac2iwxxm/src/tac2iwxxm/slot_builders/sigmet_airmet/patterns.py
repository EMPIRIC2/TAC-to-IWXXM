"""Patterns, hazard names and compass points that SIGMET and AIRMET share."""

from __future__ import annotations

import re

AHL_PREFIX = re.compile(
    r"^(?P<tt>[A-Z]{2})(?P<aa>[A-Z]{2})(?P<ii>(?=[A-Z0-9]*\d)[A-Z0-9]{2})\s+"
    r"(?P<cccc>[A-Z]{4})\s+(?P<yygggg>\d{6})"
    r"(?:\s+(?P<bbb>[A-Z]{1,3}))?\s*\n",
)


NO_VA_EXP = re.compile(r"\bNO\s+VA\s+EXP\b", re.IGNORECASE)


SIG_PHENOMENA = (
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


AIR_PHENOMENA = (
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


DIR_DEG = {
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


SIDE = "NNE|ENE|ESE|SSE|SSW|WSW|WNW|NNW|NE|SE|SW|NW|N|E|S|W"


POINT_TEXT = (
    r"(?P<lat_hemi>[NS])(?P<lat_deg>\d{2})(?:(?P<lat_min>\d{2})(?P<lat_sec>\d{2})?)?\s*"
    r"(?P<lon_hemi>[EW])(?P<lon_deg>\d{3})(?:(?P<lon_min>\d{2})(?P<lon_sec>\d{2})?)?\b"
)


ANY_POINT = re.sub(r"\?P<\w+>", "?:", POINT_TEXT)
POINT = re.compile(rf"\b{POINT_TEXT}", re.IGNORECASE)
WI_BLOCK = re.compile(r"\bWI\b(?P<body>[^\x00=]*)", re.IGNORECASE)


WI_RADIUS = re.compile(
    rf"\bWI\s+(?P<radius>\d+)\s*(?P<unit>NM|KM)\s+OF\s+(?:(?:THE\s+)?TC\s+CENT(?:RE|ER)\b|{POINT_TEXT})",
    re.IGNORECASE,
)


TC_PSN = re.compile(rf"(?:\bTC\s+CENT(?:RE|ER)\s+)?(?:\bPSN\s+)?\b{POINT_TEXT}", re.IGNORECASE)


HAZARD_TIME = re.compile(
    r"\b(?P<kind>OBS|FCST)\s+(?:AT\s+)?(?P<day>\d{2})?(?P<hhmm>(?:[01]\d|2[0-3])[0-5]\d)Z(?!\w)",
    re.IGNORECASE,
)


__all__ = [
    "AHL_PREFIX",
    "AIR_PHENOMENA",
    "ANY_POINT",
    "DIR_DEG",
    "HAZARD_TIME",
    "NO_VA_EXP",
    "POINT",
    "POINT_TEXT",
    "SIDE",
    "SIG_PHENOMENA",
    "TC_PSN",
    "WI_BLOCK",
    "WI_RADIUS",
]
