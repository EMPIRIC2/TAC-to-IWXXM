"""Wind, temperature, pressure, runway and cloud values of METAR, SPECI and TAF."""

from __future__ import annotations

import re

from tac_validate.models import Issue
from tac_validate.value_bounds.spans import Part

KT_PER_MPS = 1.943844
WIND_ERROR_KT = 250
WIND_WARNING_KT = 100
TEMPERATURE_C = (-90, 60)
QNH_HPA = (850, 1100)
QNH_INHG = (2510, 3248)
CLOUD_BASE_HUNDREDS_FT = 600
_RUNWAYS = frozenset(range(1, 37)) | {88, 99}

_WIND = re.compile(r"(?<!\S)(VRB|\d{3})(\d{2,3})(?:G(\d{2,3}))?(KT|MPS)(?!\S)")
# Hazard of an AIRMET. The empty group is the gust, which this form does not have.
_SURFACE_WIND = re.compile(r"(?<=SFC WIND )(\d{3})/(\d{2,3})()(KT|MPS)(?!\S)")
_VARIATION = re.compile(r"(?<!\S)(\d{3})V(\d{3})(?!\S)")
_TEMPERATURE = re.compile(r"(?<!\S)(M?\d{2})/(M?\d{2})(?!\S)")
_FORECAST_TEMPERATURE = re.compile(r"(?<!\S)T[XN](M?\d{2})/\d{4}Z(?!\S)")
_QNH = re.compile(r"(?<!\S)([QA])(\d{4})(?!\S)")
_RUNWAY = re.compile(r"(?<!\S)R(\d{2})[LCR]?/\S+")
_CLOUD = re.compile(r"(?<!\S)(?:FEW|SCT|BKN|OVC|VV)(\d{3})(?:CB|TCU)?(?!\S)")


def knots(speed: str, unit: str) -> float:
    """
    Return a coded speed in knots.

    Parameters
    ----------
    speed : str
        Digits.
    unit : str
        ``KT`` or ``MPS``.

    Returns
    -------
    float
        Speed in knots.
    """
    return int(speed) * (KT_PER_MPS if unit == "MPS" else 1)


def _celsius(text: str) -> int:
    """
    Return a coded temperature.

    Parameters
    ----------
    text : str
        Two digits, with ``M`` for minus.

    Returns
    -------
    int
        Degrees Celsius.
    """
    return -int(text[1:]) if text.startswith("M") else int(text)


def _wind(part: Part, pattern: re.Pattern[str]) -> list[Issue]:
    """
    Check wind direction, speed and gust.

    Parameters
    ----------
    part : Part
        Report.
    pattern : re.Pattern[str]
        Form of the wind: direction, speed, gust and unit.

    Returns
    -------
    list[Issue]
        Findings.
    """
    issues: list[Issue] = []
    for match in pattern.finditer(part.text):
        direction, mean, gust, unit = match.groups()
        top = max(knots(mean, unit), knots(gust or "0", unit))
        if direction != "VRB" and int(direction) > 360:
            issues.append(part.issue("WIND_DIRECTION_IMPOSSIBLE", match))
        if gust and int(gust) <= int(mean):
            issues.append(part.issue("WIND_GUST_NOT_ABOVE_MEAN", match))
        if top > WIND_ERROR_KT:
            issues.append(part.issue("WIND_SPEED_IMPOSSIBLE", match))
        elif top >= WIND_WARNING_KT:
            issues.append(part.issue("WIND_SPEED_UNUSUAL", match))
    issues += [
        part.issue("WIND_DIRECTION_IMPOSSIBLE", match)
        for match in _VARIATION.finditer(part.text)
        if max(int(match[1]), int(match[2])) > 360
    ]
    return issues


def _temperature(part: Part, product: str) -> list[Issue]:
    """
    Check air, dew point and forecast temperatures.

    Parameters
    ----------
    part : Part
        Report.
    product : str
        TAC product in upper case.

    Returns
    -------
    list[Issue]
        Findings.
    """
    low, high = TEMPERATURE_C
    pattern = _FORECAST_TEMPERATURE if product == "TAF" else _TEMPERATURE
    return [
        part.issue("TEMPERATURE_IMPOSSIBLE", match)
        for match in pattern.finditer(part.text)
        if any(not low <= _celsius(value) <= high for value in match.groups())
    ]


def _pressure(part: Part) -> list[Issue]:
    """
    Check the pressure in hPa or inches of mercury.

    Parameters
    ----------
    part : Part
        Report.

    Returns
    -------
    list[Issue]
        Findings.
    """
    issues: list[Issue] = []
    for match in _QNH.finditer(part.text):
        low, high = QNH_HPA if match[1] == "Q" else QNH_INHG
        if not low <= int(match[2]) <= high:
            issues.append(part.issue("PRESSURE_IMPOSSIBLE", match))
    return issues


def check_surface_wind(part: Part) -> list[Issue]:
    """
    Check the wind that is the hazard of an AIRMET.

    Parameters
    ----------
    part : Part
        Report.

    Returns
    -------
    list[Issue]
        Findings.
    """
    return _wind(part, _SURFACE_WIND)


def check_aerodrome(part: Part, product: str) -> list[Issue]:
    """
    Check the values of a METAR, SPECI or TAF.

    Parameters
    ----------
    part : Part
        Report.
    product : str
        TAC product in upper case.

    Returns
    -------
    list[Issue]
        Findings.
    """
    issues = _wind(part, _WIND) + _temperature(part, product) + _pressure(part)
    issues += [
        part.issue("RUNWAY_IMPOSSIBLE", match) for match in _RUNWAY.finditer(part.text) if int(match[1]) not in _RUNWAYS
    ]
    issues += [
        part.issue("CLOUD_BASE_UNUSUAL", match)
        for match in _CLOUD.finditer(part.text)
        if int(match[1]) > CLOUD_BASE_HUNDREDS_FT
    ]
    return issues


__all__ = ["check_aerodrome", "check_surface_wind", "knots"]
