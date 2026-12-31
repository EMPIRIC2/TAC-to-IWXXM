"""Read the value of one METAR or SPECI group: temperature, RVR, cloud, QNH and trend."""

from __future__ import annotations

import re

CLOUD_LAYER = re.compile(r"^(?:FEW|SCT|BKN|OVC)(\d{3})(CB|TCU)?$")
CLOUD_SOLIDUS = re.compile(r"^(?:FEW|SCT|BKN|OVC|VV)/{3}")
CLOUD_BAD_SUFFIX = re.compile(r"^(?:FEW|SCT|BKN|OVC)\d{3}([A-Z]{2,3})$")
RVR_TOKEN = re.compile(
    r"^R(?P<rwy>\d{2}[LCR]?)/(?P<body>[MP]?\d{4}|/////)(?P<var>V[MP]?\d{4})?(?:FT)?(?P<tend>/?[UDNX])?$"
)
RECENT = re.compile(r"^RE(?P<body>.+)$")
SEA_W = re.compile(r"^W\d{2}/(?:S\d|H\d{3})$")
TEMP_PAIR = re.compile(r"^(M?\d{2}|/{2,3})/(M?\d{2}|/{2,3})$")
QNH = re.compile(r"^(?P<pre>[QA])(?P<digits>\d{4}|/{4})$")
FM6 = re.compile(r"^FM\d{6}$")
WX_TRAILING_INTENSITY = re.compile(r"^[A-Z]{2,}[+-]$")


def parse_temp_c(token: str) -> int | None:
    """Return the temperature in Celsius, or None when it is missing.

    Examples
    --------
    >>> parse_temp_c('M05')
    -5
    """
    if token in {"//", "///"} or set(token) <= {"/"}:
        return None
    if token.startswith("M"):
        return -int(token[1:])
    return int(token)


def rvr_value_on_scale(raw: str) -> bool:
    """Return whether the RVR value is one of the steps that the handbook allows.

    Examples
    --------
    >>> rvr_value_on_scale('0375')
    True
    >>> rvr_value_on_scale('0376')
    False
    """
    if raw in {"/////", "////"}:
        return True
    body = raw.lstrip("MP")
    if not body.isdigit():
        return False
    value = int(body)
    if raw.startswith("P"):
        return value >= 2000
    if value < 400:
        return value % 25 == 0
    if value < 800:
        return value % 50 == 0
    if value <= 2000:
        return value % 100 == 0
    return False


def split_obs_trend(body: list[str]) -> tuple[list[str], list[str]]:
    """Split the tokens into the observation and the trend.

    Examples
    --------
    >>> split_obs_trend(['9999', 'BECMG', '2000'])
    (['9999'], ['BECMG', '2000'])
    """
    markers = ("BECMG", "TEMPO", "NOSIG")
    idxs = [body.index(m) for m in markers if m in body]
    if not idxs:
        return body, []
    i = min(idxs)
    return body[:i], body[i:]
