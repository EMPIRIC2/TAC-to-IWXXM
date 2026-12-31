"""Patterns and word lists that recognise the groups of a TAC report."""

from __future__ import annotations

import re

from metar_shared import tac_patterns as _tac_patterns

AHL_HEADING_LINE = _tac_patterns.AHL_HEADING_LINE_BBB3
ICAO = _tac_patterns.STATION_ICAO_TOKEN
OBS_TIME = re.compile(r"\b\d{6}Z\b")
WIND = re.compile(r"\b(?:(?:VRB|\d{3})\d{2,3}(?:G\d{2,3})?(?:KT|MPS)|CALM)\b")
# Extreme direction variation group (Guidance: counter-clockwise then clockwise).
WIND_DIR_VAR = re.compile(r"^\d{3}V\d{3}$")
# R2: CAVOK | statute miles (incl. fractions / M|P prefix) | 4-digit meters (9999)
# | 1-3 digit kilometres (10KM) | unobserved visibility //// or ////SM.
# A word boundary does not match before a solidus, and the first four slashes
# of ////// are not a visibility group.
_VIS_NOT_OBS = r"(?<![A-Z0-9/])////(?:SM)?(?![A-Z0-9/])"
VIS_OK = re.compile(
    rf"(?:\b(?:CAVOK|P?\d{{1,2}}SM|[MP]?\d{{1,2}}/\d{{1,2}}SM|\d{{1,2}}\s+[MP]?\d{{1,2}}/\d{{1,2}}SM|\d{{4}}|\d{{1,3}}KM)\b|{_VIS_NOT_OBS})",
    re.IGNORECASE,
)
# Reject MILES word / 5+ digit metre runs / absurd 4+ digit KM. Lookbehind
# skips CIS runway-state groups like R19/010060 (#1477 accepts 1-3 digit KM).
VIS_BAD = re.compile(
    r"(?<![A-Z0-9/])(\d{4,}KM|\d+MILES|\d{5,})\b",
    re.IGNORECASE,
)
# WMO-782 METAR/SPECI quality helpers (metre vis, AUTO ////, wind parse, wx grammar).
VIS_METERS = re.compile(r"^\d{4}$")
VIS_SOLIDUS = re.compile(r"^////(?:SM)?$")
WIND_PARSE = re.compile(r"^(?:(?P<dir>VRB|\d{3}))(?P<spd>\d{2,3})(?:G(?P<gust>\d{2,3}))?(?P<unit>KT|MPS)$")
# Intensity/descriptor/phenomenon forms, plus bare standalone phen (TS, FG, …)
# and VC+standalone (VCTS, VCSH). Bare TS must count as significant weather
# (WMO-No. 782 §26 / CAVOK w'w' gate) — not as an undecoded leftover.
WX_SIGNIFICANT = re.compile(
    r"^(?:[+-]|VC)?(?:MI|BC|PR|DR|BL|SH|TS|FZ)?"
    r"(?:DZ|RA|SN|SG|IC|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PY|PO|SQ|FC|SS|DS)+$"
    r"|^(?:VC)?(?:TS|SS|DS|SQ|FC|PO|BR|FG|FU|HZ|VA|DU|SA|PY|SH)$"
)
# R3: WMO 306 Table 4678 subset - intensity / descriptor / phenomenon grammar.
WX_PHENOMENA = frozenset(
    {
        "DZ",
        "RA",
        "SN",
        "SG",
        "IC",
        "PL",
        "GR",
        "GS",
        "UP",
        "BR",
        "FG",
        "FU",
        "VA",
        "DU",
        "SA",
        "HZ",
        "PY",
        "PO",
        "SQ",
        "FC",
        "SS",
        "DS",
    }
)
WX_DESCRIPTORS = ("VC", "MI", "BC", "PR", "DR", "BL", "SH", "TS", "FZ")
WX_STANDALONE = frozenset({"TS", "SS", "DS", "SQ", "FC", "PO", "BR", "FG", "FU", "HZ", "VA", "DU", "SA", "PY"})
WX_SPECIAL = frozenset({"UP", "//"})
RVR = re.compile(r"^R\d{2}")
# R8: RVR runway visual range (simplified ICAO/US shapes).
# ICAO tendency U|D|N may follow the value (and optional FT for US). EV-040: R12/1000U
# from WMO A3-1 is valid - prior pattern only allowed bare N/FT, not U/D.
# Canadian MANOBS may insert '/' before tendency (…FT/N, …FT/D).
RVR_OK = re.compile(r"^R\d{2}[LCR]?/(?:[MP]?\d{4}(?:V[MP]?\d{4})?|////)(?:FT)?(?:/[UDN]|[UDN])?$")
# CIS/Russian runway-state deposit group (Rxx/dddddd) is not ICAO RVR — skip R8.
RVR_RUNWAY_STATE = re.compile(r"^R\d{2}[LCR]?/\d{6}$")
# BoM AUTO dewpoint-not-observable (temp present, dewpoint solidus).
# Trailing solidi are non-word chars, so do not use a trailing \\b.
TEMP_DEWPOINT_NIL = re.compile(r"\bM?\d{2}///(?=\s|$|=)")
# FEW|SCT|BKN|OVC must not be followed by a letter (avoids ICAO SCTE as SCT+E).
# Parity with R4 YAML select in metar-speci-r4-cloud.yaml (#1478).
CLOUD_START = re.compile(r"^(?:(?:FEW|SCT|BKN|OVC)(?![A-Z])|VV|NSC|NCD|SKC|CLR)")
# R4: FEW|SCT|BKN|OVC + 3-digit height + optional CB|TCU; VV###|VV///; NSC|NCD|SKC|CLR.
CLOUD_OK = re.compile(
    r"^(?:(?:FEW|SCT|BKN|OVC)(?:\d{3}(?:CB|TCU|///)?|///(?:CB|TCU)?)|VV(?:\d{3}|///)|NSC|NCD|SKC|CLR)$"
)
CLOUD_LIKE = re.compile(r"^(?:(?:FEW|SCT|BKN|OVC)(?![A-Z])|VV|NSC|NCD|SKC|CLR|[A-Z]{3}\d{3})")
# Layered amounts only (NSC exclusivity / TC-EV023-001) - not VV/NSC/NCD/SKC/CLR.
LAYER_CLOUD_TOKEN = re.compile(r"^(?:FEW|SCT|BKN|OVC)\d{3}(?:CB|TCU)?$")
# R5: US METAR remarks - SLP###, P####, T########, PK WND dddss/tt.
RMK_SLP_OK = re.compile(r"^SLP\d{3}$")
RMK_P_OK = re.compile(r"^P\d{4}$")
RMK_T_OK = re.compile(r"^T\d{8}$")
RMK_PK_VAL = re.compile(r"^\d{5}/\d{2,4}$")
WX_TOKEN_SHAPE = re.compile(r"^(?://|[+-]{1,2}[A-Z]{2,8}|[A-Z]{2,8}[+-]|[+-]?[A-Z]{2,8})$")
TEMP = re.compile(r"\bM?\d{2}/M?\d{2}\b")
QNH_GROUP = re.compile(r"\b[QA]\d{4}\b")
QNH_NOT_OBS = re.compile(r"\b[QA]////(?=\s|$)")
TAF_VALIDITY = re.compile(r"\b\d{4}/\d{4}\b")
TAF_FM = re.compile(r"^FM(?:\d{6})?$")
TAF_PROB = re.compile(r"^PROB(\d{2})$")
TAF_TL = re.compile(r"^TL(?:\d{4})?$")
TAF_AT = re.compile(r"^AT(?:\d{4})?$")
TAF_TX_TN = re.compile(r"^T[XN]-?\d{2}/\d{4}Z$")
VALID_PERIOD = re.compile(r"\bVALID\s+\d{6}/\d{6}\b", re.IGNORECASE)
DTG_LINE = re.compile(r"(?m)^\s*DTG\s*:", re.IGNORECASE)
VAAC_LINE = re.compile(r"(?m)^\s*VAAC\s*:", re.IGNORECASE)
VOLCANO_LINE = re.compile(r"(?m)^\s*VOLCANO\s*:\s*(.*)$", re.IGNORECASE)
RMK_LINE = re.compile(r"(?m)^\s*RMK\s*:\s*(.*)$", re.IGNORECASE)
NXT_ADVISORY_LINE = re.compile(r"(?m)^\s*NXT\s+ADVISORY\s*:\s*(.*)$", re.IGNORECASE)
NO_VA_EXP = re.compile(r"\bNO\s+VA\s+EXP\b", re.IGNORECASE)
SWXC_LINE = re.compile(r"(?m)^\s*SWXC\s*:", re.IGNORECASE)
SWX_EFFECT_LINE = re.compile(r"(?m)^\s*SWX\s+EFFECT\s*:\s*(.+?)\s*$", re.IGNORECASE)
OBS_SWX_LINE = re.compile(r"(?m)^\s*OBS\s+SWX\s*:\s*(.+)$", re.IGNORECASE)
NO_SWX_EXP = re.compile(r"\bNO\s+SWX\s+EXP\b", re.IGNORECASE)
# SpaceWxPhenomena register prefixes (vendor CSV) - TAC EFFECT uses spaces.
SWX_EFFECT_PREFIX: dict[str, str] = {
    "HF COM": "HF_COM",
    "GNSS": "GNSS",
    "RADIATION": "RADIATION",
    "SATCOM": "SATCOM",
}
MAX_WIND_LINE = re.compile(r"(?m)^\s*MAX\s+WIND\s*:", re.IGNORECASE)
SVO_LINE = re.compile(r"(?m)^\s*SVO\s*:", re.IGNORECASE)
ONSET_LINE = re.compile(r"(?m)^\s*ONSET\s*:\s*(.*)$", re.IGNORECASE)
DUR_LINE = re.compile(r"(?m)^\s*DUR\s*:\s*(.*)$", re.IGNORECASE)
TC_LINE = re.compile(r"(?m)^\s*TC\s*:\s*(.*)$", re.IGNORECASE)
CB_LINE = re.compile(r"(?m)^\s*CB\s*:\s*(.*)$", re.IGNORECASE)
NXT_MSG_LINE = re.compile(r"(?m)^\s*NXT\s+MSG\s*:\s*(.*)$", re.IGNORECASE)
# F23 theme G1 - general SIGMET exceptional TAC shapes (#733).
SIGMET_POINT_COORD = re.compile(r"\b[NS]\d{4,5}\s+[EW]\d{5,7}\b")
SIGMET_LEVEL_RANGE = re.compile(
    r"\b(?:FL\d{3}/\d{3}|SFC/FL\d{3}|\d{4}/\d{4}FT|\d{3,4}(?:FT|M)/FL\d{2,3})\b",
)
SIGMET_SINGLE_LEVEL = re.compile(r"\b(?:FL\d{3}|\d{4}(?:FT|M))\b")
SIGMET_TOP_ABV_BLW = re.compile(r"\bTOP\s+(?:ABV|BLW)\b")
SIGMET_WI = re.compile(r"\bWI\b")
SIGMET_STNR = re.compile(r"\bSTNR\b")
SIGMET_MOV = re.compile(r"\bMOV\b")
# Habana-style idiom: MOV immediately followed by STNR (no direction/speed).
SIGMET_MOV_STNR_ADJACENT = re.compile(r"\bMOV\s+STNR\b")
# Directional movement (compass) — conflicts with STNR when both appear.
SIGMET_MOV_DIR = re.compile(
    r"\bMOV\s+(?:N|NE|E|SE|S|SW|W|NW)\b",
)
SIGMET_CNL = re.compile(r"\bCNL\b")
SIGMET_COR = re.compile(r"\bCOR\b")
SIGMET_SEQ = re.compile(r"\bSIGMET\s+(\d{1,3})\b")
SIGMET_NO_SEQ = re.compile(r"\bSIGMET\s+VALID\b")
AIRMET_SEQ = re.compile(r"\bAIRMET\s+(\d{1,3})\b")
AIRMET_NO_SEQ = re.compile(r"\bAIRMET\s+VALID\b")
SIGMET_VALID_PAIR = re.compile(r"\bVALID\s+(\d{6})/(\d{6})\b")
SIGMET_FIR_CTA = re.compile(r"\b(?:FIR(?:/UIR)?|CTA|UIR)\b")
SIGMET_OBS_FCST = re.compile(r"\b(?:OBS|FCST)\b")
SIGMET_INTENSITY = re.compile(r"\b(?:INTSF|WKN|NC|DECR)\b")
SIGMET_VA_TOKEN = re.compile(r"\bVA\b")
SIGMET_TC_TOKEN = re.compile(r"\bTC\b")
# Volcano identity: Annex-3 ``MT … PSN``, or operational ``VA [ERUPTION] [MT] NAME PSN``
# (MHTG live form omits ``MT`` / ``ERUPTION``). Do not treat ``VA CLD`` as a name.
SIGMET_VA_VOLCANO = re.compile(
    r"\bMT\b.+\bPSN\b"
    r"|\bPSN\b.+\bMT\b"
    r"|\bVA(?:\s+ERUPTION)?(?:\s+MT)?\s+(?!CLD\b)[A-Z][A-Z0-9 \-]{0,40}?\bPSN\b"
)
SIGMET_VA_CLD = re.compile(r"\bVA\s+CLD\b")
SIGMET_NO_VA_EXP = re.compile(r"\bNO\s+VA\s+EXP\b")
SIGMET_CNL_FIR_MOVED = re.compile(r"\b(?:AND|MOV)\s+TO\s+FIR\b")
# TC SIGMET - name/PSN identity vs OF TC CENTRE geometry (#829).
# Identity: ``TC name PSN`` (Annex 3) or ``TC name OBS AT`` (US WC without PSN).
# Exclude CENTRE/CENTER so ``TC CENTRE PSN`` forecast lines are not names.
SIGMET_TC_IDENTITY = re.compile(r"\bTC\s+(?!CENTRE\b|CENTER\b)([A-Z][A-Z0-9-]*)\s+(?:PSN\b|OBS\s+AT\b)")
SIGMET_OF_TC_CENTRE = re.compile(r"\bOF\s+TC\s+CENTRE\b")
SIGMET_TC_NAME = re.compile(r"\bTC\s+(?!CENTRE\b|CENTER\b)([A-Z][A-Z0-9-]*)\b")
WS_MAX_VALIDITY_HOURS = 4.0
WV_MAX_VALIDITY_HOURS = 6.0
WC_MAX_VALIDITY_HOURS = 6.0
# Candidate phrases for WMO membership (includes unknown/sad forms).
RECENT_WX = re.compile(r"^RE[A-Z]{2,}$")
LAYER_CLOUD_PARTS = re.compile(r"^(FEW|SCT|BKN|OVC)\d{3}(CB|TCU)?$")
METAR_SPECI_SKIP = frozenset({"METAR", "SPECI", "COR", "AUTO", "NIL", "CAVOK", "NOSIG"})
TAF_SKIP = frozenset({"TAF", "AMD", "COR", "NIL", "CNL", "CAVOK"})
