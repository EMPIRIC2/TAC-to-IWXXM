"""Positions, flight levels, movement and sequence numbers of warnings and advisories."""

from __future__ import annotations

import re

from tac_validate.models import Issue
from tac_validate.value_bounds.spans import Part

MAX_FLIGHT_LEVEL = 650
MAX_MOVEMENT = {"KT": 150, "KMH": 300}

# Not the number after the word SIGMET or AIRMET, such as N12.
_POSITION = re.compile(
    r"(?<![A-Z0-9])(?<!SIGMET )(?<!AIRMET )(?:[NS](?P<lat>\d{2})|[EW](?P<lon>\d{3}))(?P<minutes>\d{2})?(?![A-Z0-9])"
)
_LEVEL = re.compile(r"(?<![A-Z0-9])FL(\d{3})(?![A-Z0-9])")
_LAYER = re.compile(r"(?<![A-Z0-9])(FL)?(\d{3,5})/(FL)?(\d{3,5})(FT|M)?(?![A-Z0-9/])")
_MOVEMENT = re.compile(r"\bMOV:?\s+[NSEW]{1,3}\b(?:\s+((\d+)(KT|KMH))(?![A-Z0-9])|(?!\s+\d))")
_NUMBER = re.compile(r"\b(?:SIGMET|AIRMET)\s+(\S+)\s+VALID\b")
# 2, T01, and 30C of a convective SIGMET.
_NUMBER_FORM = re.compile(r"[A-Z]?\d{1,3}[A-Z]?")


def _positions(part: Part) -> list[Issue]:
    """
    Check latitudes and longitudes.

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
    for match in _POSITION.finditer(part.text):
        limit = 90 if match["lat"] else 180
        degrees, minutes = int(match["lat"] or match["lon"]), int(match["minutes"] or 0)
        if degrees + minutes / 60 > limit:
            issues.append(part.issue("POSITION_IMPOSSIBLE", match))
        elif minutes > 59:
            issues.append(part.issue("POSITION_MINUTES_UNUSUAL", match))
    return issues


def _levels(part: Part) -> list[Issue]:
    """
    Check flight levels and the order of a layer.

    Parameters
    ----------
    part : Part
        Report.

    Returns
    -------
    list[Issue]
        Findings.
    """
    issues = [
        part.issue("LEVEL_UNUSUAL", match) for match in _LEVEL.finditer(part.text) if int(match[1]) > MAX_FLIGHT_LEVEL
    ]
    issues += [
        part.issue("LEVELS_REVERSED", match)
        for match in _LAYER.finditer(part.text)
        if (match[1] or match[5]) and int(match[2]) > int(match[4])
    ]
    return issues


def _movement(part: Part, product: str) -> list[Issue]:
    """
    Check the speed of a movement.

    Parameters
    ----------
    part : Part
        Report.
    product : str
        TAC product in upper case. A VONA gives only the direction.

    Returns
    -------
    list[Issue]
        Findings.
    """
    issues: list[Issue] = []
    for match in _MOVEMENT.finditer(part.text):
        if match[1] is None:
            if product != "VONA":
                issues.append(part.issue("MOVEMENT_WITHOUT_SPEED", match))
        elif int(match[2]) > MAX_MOVEMENT[match[3]]:
            issues.append(part.issue("MOVEMENT_SPEED_UNUSUAL", match, 1))
    return issues


def check_areas(part: Part, product: str) -> list[Issue]:
    """
    Check positions, levels, movement and the sequence number.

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
    issues = _positions(part) + _levels(part) + _movement(part, product)
    number = _NUMBER.search(part.text)
    if number and not _NUMBER_FORM.fullmatch(number[1]):
        issues.append(part.issue("SEQUENCE_NUMBER_FORMAT", number, 1))
    return issues


__all__ = ["check_areas"]
