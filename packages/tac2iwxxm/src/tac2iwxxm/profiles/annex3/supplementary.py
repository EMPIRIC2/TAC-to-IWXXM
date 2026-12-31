"""Write the wind shear and the state of the sea."""

from __future__ import annotations

from typing import Any, cast

from tac2iwxxm.profiles.annex3.namespaces import NIL_NOT_OBS, SEA_STATE_HREF
from tac2iwxxm.profiles.annex3.units import format_celsius
from tac2iwxxm.profiles.annex3.visibility import runway_xml


def wind_shear_block(ir: dict[str, Any]) -> str:
    """
    Write the runways with wind shear.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed report.

    Returns
    -------
    str
        ``iwxxm:windShear``, or an empty string.
    """
    runways = cast(list[str], ir.get("wind_shear_runways") or [])
    if not runways:
        return ""
    if runways == ["ALL"]:
        shear = '        <iwxxm:AerodromeWindShear allRunways="true"/>\n'
    else:
        inner = "".join(runway_xml(runway, f"ws.{idx}") for idx, runway in enumerate(runways, start=1))
        shear = f"        <iwxxm:AerodromeWindShear>\n{inner}        </iwxxm:AerodromeWindShear>\n"
    return f"      <iwxxm:windShear>\n{shear}      </iwxxm:windShear>\n"


def sea_block(ir: dict[str, Any]) -> str:
    """
    Write the sea temperature with the state of the sea or the wave height.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed report.

    Returns
    -------
    str
        ``iwxxm:seaCondition``, or an empty string.
    """
    sea = cast(dict[str, Any] | None, ir.get("sea"))
    if sea is None:
        return ""
    not_observed = f'uom="N/A" xsi:nil="true" nilReason="{NIL_NOT_OBS}"/>'
    temp = (
        f"<iwxxm:seaSurfaceTemperature {not_observed}"
        if sea["temp_c"] is None
        else f'<iwxxm:seaSurfaceTemperature uom="Cel">{format_celsius(sea["temp_c"])}</iwxxm:seaSurfaceTemperature>'
    )
    if "state" not in sea:
        height = sea["wave_height_m"]
        wave = (
            f"<iwxxm:significantWaveHeight {not_observed}"
            if height is None
            else f'<iwxxm:significantWaveHeight uom="m">{height}</iwxxm:significantWaveHeight>'
        )
    elif sea["state"] is None:
        wave = f'<iwxxm:seaState xsi:nil="true" nilReason="{NIL_NOT_OBS}"/>'
    else:
        wave = f'<iwxxm:seaState xlink:href="{SEA_STATE_HREF.format(state=sea["state"])}"/>'
    return f"""      <iwxxm:seaCondition>
        <iwxxm:AerodromeSeaCondition>
          {temp}
          {wave}
        </iwxxm:AerodromeSeaCondition>
      </iwxxm:seaCondition>
"""


__all__ = ["sea_block", "wind_shear_block"]
