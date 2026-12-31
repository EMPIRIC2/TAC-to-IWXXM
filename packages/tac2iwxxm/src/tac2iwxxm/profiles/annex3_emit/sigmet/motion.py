"""Write the movement of a hazard."""

from __future__ import annotations

from typing import Any


def _motion_deg_text(degrees: int | float) -> str:
    """
    Format a motion bearing, keeping half-degree compass points.

    Parameters
    ----------
    degrees : int | float
        Bearing from true north.

    Returns
    -------
    str
        Whole degrees as an integer, otherwise one decimal place.
    """
    number = float(degrees)
    if number.is_integer():
        return str(int(number))
    return f"{number:.1f}"


def sigmet_motion_xml(ir: dict[str, Any]) -> str:
    """
    Write the movement of a hazard.

    Parameters
    ----------
    ir : dict[str, Any]
        Values read from the report.

    Returns
    -------
    str
        XML text, or an empty text when the report has no such group.

    Examples
    --------
    >>> "[kn_i]" in sigmet_motion_xml({"motion_dir_deg": 90, "motion_speed_kt": 10})
    True
    >>> sigmet_motion_xml({})
    ''
    """
    if ir.get("stationary"):
        return """
              <iwxxm:directionOfMotion uom="deg" xsi:nil="true" nilReason="http://codes.wmo.int/common/nil/inapplicable"/>
              <iwxxm:speedOfMotion uom="[kn_i]">0</iwxxm:speedOfMotion>"""
    if "motion_dir_deg" in ir and "motion_speed_kmh" in ir:
        return f"""
              <iwxxm:directionOfMotion uom="deg">{_motion_deg_text(ir["motion_dir_deg"])}</iwxxm:directionOfMotion>
              <iwxxm:speedOfMotion uom="km/h">{int(ir["motion_speed_kmh"])}</iwxxm:speedOfMotion>"""
    if "motion_dir_deg" in ir and "motion_speed_kt" in ir:
        return f"""
              <iwxxm:directionOfMotion uom="deg">{_motion_deg_text(ir["motion_dir_deg"])}</iwxxm:directionOfMotion>
              <iwxxm:speedOfMotion uom="[kn_i]">{int(ir["motion_speed_kt"])}</iwxxm:speedOfMotion>"""
    if "motion_dir_deg" in ir:
        return f"""
              <iwxxm:directionOfMotion uom="deg">{_motion_deg_text(ir["motion_dir_deg"])}</iwxxm:directionOfMotion>"""
    return ""


__all__ = ["sigmet_motion_xml"]
