"""Read each area of an AIRMET that has more than one."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.slot_builders.sigmet_airmet.hazard import read_hazard
from tac2iwxxm.slot_builders.sigmet_airmet.patterns import AIR_PHENOMENA
from tac2iwxxm.slot_builders.sigmet_airmet.phenomena import detect_phenomenon

_AIR_AREA_BOUNDARY = re.compile(
    r"\s+AND\s+(?=(?:MOD|ISOL|OCNL|FRQ|MT|MTN|IFR)\s+)",
    re.IGNORECASE,
)


def split_airmet_areas(body: str) -> list[str]:
    """
    Split the text of an AIRMET that has more than one area.

    Parameters
    ----------
    body : str
        Text after the valid period.

    Returns
    -------
    list[str]
        Text of each area.

    Examples
    --------
    >>> split_airmet_areas("MOD TURB N OF N10 AND MOD ICE S OF N05")
    ['MOD TURB N OF N10', 'MOD ICE S OF N05']
    """
    segments = [segment.strip() for segment in _AIR_AREA_BOUNDARY.split(body) if segment.strip()]
    return segments if len(segments) > 1 else [body]


def airmet_area_ir(segment: str, *, default_phenomenon: str | None = None) -> dict[str, Any]:
    """
    Read one area of an AIRMET.

    Parameters
    ----------
    segment : str
        Text of the area.
    default_phenomenon : str | None, optional
        Hazard to use when the caller knows it already.

    Returns
    -------
    dict[str, Any]
        Values read from the area.

    Examples
    --------
    >>> airmet_area_ir("MOD TURB FCST N OF N10 FL100/200")["phenomenon"]
    'MOD_TURB'
    """
    area: dict[str, Any] = {"product": "AIRMET"}
    area_phenomenon = default_phenomenon or detect_phenomenon(segment, AIR_PHENOMENA)
    if area_phenomenon is not None:
        area["phenomenon"] = area_phenomenon
    read_hazard(area, segment)
    return area


def apply_airmet_area_to_ir(ir: dict[str, Any], area: dict[str, Any]) -> None:
    """
    Copy the values of one area into the report.

    Parameters
    ----------
    ir : dict[str, Any]
        Values of the report. This function changes them.
    area : dict[str, Any]
        Values of the area.

    Examples
    --------
    >>> report = {"product": "AIRMET"}
    >>> apply_airmet_area_to_ir(report, {"phenomenon": "MOD_ICE"})
    >>> report["phenomenon"]
    'MOD_ICE'
    """
    ir.update(area)


__all__ = ["airmet_area_ir", "apply_airmet_area_to_ir", "split_airmet_areas"]
