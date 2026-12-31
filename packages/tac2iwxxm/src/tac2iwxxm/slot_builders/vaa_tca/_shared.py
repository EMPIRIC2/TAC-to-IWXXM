"""VAA / TCA TAC → IR parsers (F6.f annex3 path)."""

from __future__ import annotations

# Imports/constants consumed by exec'd part bodies.
import re
from datetime import UTC, datetime, timedelta
from typing import Any

from tac2iwxxm.time_anchor import short_dtg_to_iso

_FIELD_LINE = re.compile(r"^(?P<key>[A-Z0-9 /+]+?):\s*(?P<val>.*)$")

_DTG_SHORT = re.compile(r"(?P<yyyy>\d{4})(?P<mm>\d{2})(?P<dd>\d{2})/(?P<hh>\d{2})(?P<mi>\d{2})Z")

_PSN = re.compile(r"(?P<ns>[NS])(?P<lat>\d{4,5})\s+(?P<ew>[EW])(?P<lon>\d{5,6})")

_POINT = re.compile(r"(?P<ns>[NS])(?P<lat>\d{4})\s+(?P<ew>[EW])(?P<lon>\d{5})")

_ERUPTION_AT = re.compile(
    r"ERUPTION\s+AT\s+(?P<dtg>\d{8}/\d{4}Z)\s*(?P<rest>.*)$",
    re.IGNORECASE,
)

# The Z is optional: some centres leave it out of forecast times (``22/0600 S1406``).
_DAY_HHMM = re.compile(r"(?P<dd>\d{2})/(?P<hh>\d{2})(?P<mi>\d{2})Z?")

# Forecast labels vary: "+6 HR", "+6HR", a line break inside the label, no colon.
_FCST_LABEL = re.compile(
    r"^[ \t]*FCST\s+(?P<what>VA\s+CLD|PSN|MAX\s+WIND)\b(?:\s*\+\s*(?P<hours>\d{1,2})\s*(?:H(?:(?:OU)?RS?)?\b|(?=\s*:)))?"
    r"(?P<colon>\s*:)?",
    re.MULTILINE | re.IGNORECASE,
)

# A forecast line whose label is not in the template, such as "FCST VA CLD (+6 HR): ...".
_FCST_LINE = re.compile(r"FCST\b(?P<val>.*)$", re.IGNORECASE)

_PSN_WITHOUT_COLON = re.compile(r"^[ \t]*PSN[ \t]+(?=[NS]\d)", re.MULTILINE)

_RMK_LABEL = re.compile(r"^[ \t]*RMK\s*:", re.MULTILINE)

_VAA_LABELS = frozenset(
    {
        "STATUS",
        "DTG",
        "VAAC",
        "VOLCANO",
        "PSN",
        "AREA",
        "SOURCE ELEV",
        "SUMMIT ELEV",
        "ADVISORY NR",
        "INFO SOURCE",
        "ERUPTION DETAILS",
        "OBS VA DTG",
        "OBS VA CLD",
        "EST VA DTG",
        "EST VA CLD",
        "RMK",
        "NXT ADVISORY",
    }
)

_TCA_LABELS = frozenset(
    {
        "STATUS",
        "DTG",
        "TCAC",
        "TC",
        "ADVISORY NR",
        "OBS PSN",
        "CB",
        "MOV",
        "INTST CHANGE",
        "C",
        "MAX WIND",
        "RMK",
        "NXT MSG",
        "NXT ADVISORY",
    }
)

_NIL_REASON = {
    "UNKNOWN": "unknown",
    "NIL": "missing",
    "NOT AVBL": "missing",
    "NOT AVAILABLE": "missing",
    "NOT PROVIDED": "missing",
}

_FCST_STATUS = {
    "NO VA EXP": "NO_VOLCANIC_ASH_EXPECTED",
    "NOT AVBL": "NOT_AVAILABLE",
    "NOT AVAILABLE": "NOT_AVAILABLE",
    "NOT PROVIDED": "NOT_PROVIDED",
}

_NOT_IDENTIFIABLE = re.compile(
    r"^VA\s+NOT\s+IDENTIFIABLE(?:\s+(?:FM|FROM|ON)\s+(?:SATELLITE|STLT|SAT)(?:\s+(?:DATA|IMAGERY))?)?\b",
)

_LAYER_WIND = re.compile(
    r"(?:\bWINDS?\s+)?\b(?:SFC/FL(?P<top>\d{2,3})|FL(?P<lo>\d{2,3})(?:/(?P<hi>\d{2,3}))?)\s+"
    r"(?:(?P<vrb>VRB)|(?P<dir>\d{3})/)(?P<spd>\d{1,3})\s*(?P<unit>KT|MPS)\b",
)

_ELEVATION = re.compile(r"(?P<value>-?\d+)\s*(?P<unit>M|FT)(?:\s+AMSL)?(?:\s*\([^)]*\))?(?:\s+AMSL)?")

_NO_NEXT = re.compile(r"\bNO\s+(?:FURTHER|MSG|ADVISORY)\b")

_NEXT_TIME = re.compile(
    r"(?P<before>(?:WILL\s+BE\s+ISSUED\s+BY|NO\s+LATER\s+THAN|NLT|BFR|BY)\s+)?(?P<dtg>(?:\d{8}|\d{2})\s*/\s*\d{4}Z)",
)

_WIND = re.compile(r"(?P<spd>\d+)\s*(?P<unit>MPS|KT)")

_PRESSURE = re.compile(r"(\d+)\s*HPA")

_STNR = re.compile(r"\bSTNR\b", re.IGNORECASE)

# WMO KNHC example: a dissipated cyclone has solidi for the forecast position and wind.
_SOLIDUS_PSN = re.compile(r"[NS]/+\s+[EW]/+")
_SOLIDUS_WIND = re.compile(r"/+\s*(?:KT|MPS)")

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

_MOV_TCA = re.compile(
    r"(?P<dir>NNE|ENE|ESE|SSE|SSW|WSW|WNW|NNW|NE|SE|SW|NW|N|E|S|W)\s+"
    r"(?P<spd>\d+)\s*(?P<uom>KMH|KM/?H|KT|MPS)?",
    re.IGNORECASE,
)

_CB_WI = re.compile(
    r"WI\s+(?P<rad>\d+)\s*NM\s+OF\s+TC\s+CENTRE(?:\s+TOP\s+(?:(?P<side>ABV|BLW)\s+)?FL(?P<fl>\d+))?",
    re.IGNORECASE,
)

_INTST_MAP = {
    "INTSF": "INTENSIFY",
    "WKN": "WEAKEN",
    "NC": "NO_CHANGE",
}
