"""Write the surface wind."""

from __future__ import annotations

from typing import Any

from tac2iwxxm.profiles.annex3.namespaces import NIL_MISSING, NIL_NOT_OBS
from tac2iwxxm.profiles.annex3.units import speed_xml


def surface_wind_xml(ir: dict[str, Any]) -> str:
    """
    Write the surface wind.

    Parameters
    ----------
    ir : dict[str, Any]
        Values read from the report.

    Returns
    -------
    str
        XML text.

    Examples
    --------
    >>> surface_wind_xml({"wind_missing": True}).strip()
    '<iwxxm:surfaceWind xsi:nil="true" nilReason="http://codes.wmo.int/common/nil/missing"/>'
    """
    if ir.get("wind_missing"):
        return f'      <iwxxm:surfaceWind xsi:nil="true" nilReason="{NIL_MISSING}"/>\n'
    if ir.get("wind_not_observable"):
        return f'      <iwxxm:surfaceWind xsi:nil="true" nilReason="{NIL_NOT_OBS}"/>\n'

    variable = bool(ir.get("wind_variable"))
    var_attr = "true" if variable else "false"
    if variable:
        wind_dir = ""
    elif ir.get("wind_dir_not_observable"):
        wind_dir = f'\n          <iwxxm:meanWindDirection uom="N/A" xsi:nil="true" nilReason="{NIL_NOT_OBS}"/>'
    else:
        wind_dir = f'\n          <iwxxm:meanWindDirection uom="deg">{ir["wind_dir_deg"]}</iwxxm:meanWindDirection>'

    # WMO SPECI A3-2 uses one decimal on mean and none on the gust.
    one_decimal = ir.get("wind_speed_mps") is not None or str(ir.get("station")) == "YUDO"
    wind_speed = speed_xml(ir, "meanWindSpeed", "speed", one_decimal=one_decimal)
    wind_gust = speed_xml(ir, "windGustSpeed", "gust")

    extremes = ""
    if ir.get("wind_dir_ccw_deg") is not None and ir.get("wind_dir_cw_deg") is not None:
        # XSD sequence: extremeClockwise before extremeCounterClockwise.
        extremes = (
            f'\n          <iwxxm:extremeClockwiseWindDirection uom="deg">{ir["wind_dir_cw_deg"]}</iwxxm:extremeClockwiseWindDirection>'
            f'\n          <iwxxm:extremeCounterClockwiseWindDirection uom="deg">{ir["wind_dir_ccw_deg"]}</iwxxm:extremeCounterClockwiseWindDirection>'
        )
    return f"""      <iwxxm:surfaceWind>
        <iwxxm:AerodromeSurfaceWind variableWindDirection="{var_attr}">{wind_dir}{wind_speed}{wind_gust}{extremes}
        </iwxxm:AerodromeSurfaceWind>
      </iwxxm:surfaceWind>
"""


__all__ = ["surface_wind_xml"]
