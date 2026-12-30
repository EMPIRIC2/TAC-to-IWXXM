"""Line values of VAA, TCA, SWXA and VONA."""

from __future__ import annotations

import re

from tac_validate.models import Issue
from tac_validate.value_bounds.aerodrome import knots
from tac_validate.value_bounds.spans import Part

CYCLONE_WIND_KT = 200.5
CYCLONE_HPA = (850, 1050)
VOLCANO_TOP = {"M": 8100, "FT": 27000}
CB_RADIUS_NM = 1000
CYCLONE_CHANGES = frozenset({"INTSF", "WKN", "NC"})

_WIND = re.compile(r"\bMAX WIND(?:\s*\+\d+\s*HR)?:\s*((\d+)(KT|MPS))\b")
_CENTRE = re.compile(r"^[ \t]*C:\s*((\d+)HPA)\b", re.MULTILINE)
_ELEVATION = re.compile(r"\bSOURCE ELEV:\s*((\d+)(M|FT))\b")
_NUMBER = re.compile(r"\b(?:ADVISORY|NOTICE) NR:\s*(\S+)")
_NUMBER_FORM = re.compile(r"\d{4}/\d+")
_RADIUS = re.compile(r"\bWI\s+((\d+)NM) OF TC CENTRE\b")
_CHANGE = re.compile(r"^[ \t]*INTST CHANGE:[ \t]*(\S.*?)[ \t]*$", re.MULTILINE)


def check_advisory(part: Part) -> list[Issue]:
    """
    Check cyclone wind, pressure and intensity change, volcano height, numbers and CB distance.

    Parameters
    ----------
    part : Part
        Advisory.

    Returns
    -------
    list[Issue]
        Findings.
    """
    low, high = CYCLONE_HPA
    text = part.text
    return [
        *(
            part.issue("WIND_SPEED_IMPOSSIBLE", match, 1)
            for match in _WIND.finditer(text)
            if knots(match[2], match[3]) > CYCLONE_WIND_KT
        ),
        *(
            part.issue("PRESSURE_IMPOSSIBLE", match, 1)
            for match in _CENTRE.finditer(text)
            if not low <= int(match[2]) <= high
        ),
        *(
            part.issue("ELEVATION_IMPOSSIBLE", match, 1)
            for match in _ELEVATION.finditer(text)
            if int(match[2]) > VOLCANO_TOP[match[3]]
        ),
        *(
            part.issue("ADVISORY_NUMBER_FORMAT", match, 1)
            for match in _NUMBER.finditer(text)
            if not _NUMBER_FORM.fullmatch(match[1])
        ),
        *(
            part.issue("CB_RADIUS_UNUSUAL", match, 1)
            for match in _RADIUS.finditer(text)
            if int(match[2]) > CB_RADIUS_NM
        ),
        *(
            part.issue("VALUE_NOT_LISTED", match, 1)
            for match in _CHANGE.finditer(text)
            if match[1] not in CYCLONE_CHANGES
        ),
    ]


__all__ = ["check_advisory"]
