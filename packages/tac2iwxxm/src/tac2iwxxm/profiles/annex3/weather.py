"""Write the present and recent weather."""

from __future__ import annotations

from typing import Any, cast
from xml.sax.saxutils import escape

from tac2iwxxm.profiles.annex3.namespaces import NIL_NOT_OBS, WX_HREF


def present_weather_block(ir: dict[str, Any]) -> str:
    """
    Write the present weather.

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
    >>> present_weather_block({"present_weather": ["-RA"]}).strip()
    '<iwxxm:presentWeather xlink:href="http://codes.wmo.int/306/4678/-RA"/>'
    """
    if ir.get("present_weather_not_observable"):
        return f'      <iwxxm:presentWeather xsi:nil="true" nilReason="{NIL_NOT_OBS}"/>\n'
    codes_raw = ir.get("present_weather")
    if not isinstance(codes_raw, list):
        return ""
    codes = [str(c) for c in cast(list[Any], codes_raw)]
    parts: list[str] = []
    for code in codes:
        href = escape(WX_HREF.format(code=code))
        parts.append(f'      <iwxxm:presentWeather xlink:href="{href}"/>')
    return ("\n".join(parts) + "\n") if parts else ""


def recent_weather_block(ir: dict[str, Any]) -> str:
    """
    ICAO recent-weather groups (RETS, RESHRA) on the default profile.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed report. ``recent_weather`` is a list of 4678 codes.

    Returns
    -------
    str
        ``iwxxm:recentWeather`` elements, or an empty string.
    """
    codes_raw = ir.get("recent_weather")
    if not isinstance(codes_raw, list):
        return ""
    parts: list[str] = []
    for code in cast(list[Any], codes_raw):
        if code == "//":
            parts.append(f'      <iwxxm:recentWeather xsi:nil="true" nilReason="{NIL_NOT_OBS}"/>')
            continue
        href = escape(WX_HREF.format(code=str(code)))
        parts.append(f'      <iwxxm:recentWeather xlink:href="{href}"/>')
    return ("\n".join(parts) + "\n") if parts else ""


__all__ = ["present_weather_block", "recent_weather_block"]
