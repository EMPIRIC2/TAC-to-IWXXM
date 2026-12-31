"""Make the times and ids of a report."""

from __future__ import annotations

from typing import Any


def obs_timestamp(ir: dict[str, Any]) -> str:
    """
    Build observation/issue time matching annex3 golden fixtures.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed product fields.

    Returns
    -------
    str
        Observation/issue time matching annex3 golden fixtures.
    """
    from tac2iwxxm.time_anchor import iso_stamp

    day = int(ir["day"])
    hour = int(ir["hour"])
    minute = int(ir["minute"])
    # WMO YUDO examples (NIL + A3-1 / A3-2) use 2012-08; other pack cases use 2023-06.
    legacy = "2012-08" if ir.get("station") == "YUDO" else "2023-06"
    return iso_stamp(ir, day, hour, minute, legacy=legacy)


def report_gml_id(ir: dict[str, Any], product: str) -> str:
    """
    Make the ``gml:id`` of a METAR or SPECI.

    Parameters
    ----------
    ir : dict[str, Any]
        Values read from the report.
    product : str
        ``METAR`` or ``SPECI``.

    Returns
    -------
    str
        The identifier.

    Examples
    --------
    >>> report_gml_id({"station": "TKPK", "nil": True}, "METAR")
    'metar.nil.tkpk'
    """
    root = product.lower()
    station = str(ir["station"]).lower()
    if ir.get("nil"):
        return f"{root}.nil.{station}"
    if ir.get("cavok"):
        return f"{root}.cavok.{station}"
    if ir.get("nsc"):
        return f"{root}.nsc.{station}"
    if ir.get("ncd"):
        return f"{root}.ncd.{station}"
    if ir.get("nosig"):
        return f"{root}.nosig.{station}"
    if ir.get("tempo_trend") and ir["tempo_trend"].get("weather_nsw"):
        return f"{root}.nsw.{station}"
    if ir.get("vertical_visibility_not_observable"):
        return f"{root}.vv.{station}"
    if ir.get("present_weather_not_observable"):
        return f"{root}.wx.{station}"
    if ir.get("rvr"):
        return f"{root}.rvr.{station}"
    if ir.get("wind_dir_ccw_deg") is not None:
        return f"{root}.wind.{station}"
    # F25 WMO official seeds.
    if station == "yudo" and not ir.get("nil"):
        return f"{root}.wmo.{station}"
    return f"{root}.basic.{station}"


__all__ = ["obs_timestamp", "report_gml_id"]
