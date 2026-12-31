"""Write a METAR or SPECI as ICAO IWXXM."""

from __future__ import annotations

from typing import Any

from tac2iwxxm.profiles.annex3.aerodrome import aerodrome_block
from tac2iwxxm.profiles.annex3.clouds import cloud_block
from tac2iwxxm.profiles.annex3.identifiers import obs_timestamp, report_gml_id
from tac2iwxxm.profiles.annex3.supplementary import sea_block, wind_shear_block
from tac2iwxxm.profiles.annex3.surface_wind import surface_wind_xml
from tac2iwxxm.profiles.annex3.trend_forecast import trend_forecasts
from tac2iwxxm.profiles.annex3.units import format_celsius, format_hectopascals
from tac2iwxxm.profiles.annex3.visibility import runway_range_block, visibility_block
from tac2iwxxm.profiles.annex3.weather import present_weather_block, recent_weather_block
from tac2iwxxm.profiles.code_lists import NAMESPACES, NIL_MISSING, NIL_NOT_OBS


def build_observation_and_trends(ir: dict[str, Any]) -> tuple[str, str]:
    """
    Build IWXXM observation element and trailing trendForecast elements.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed METAR/SPECI IR.

    Returns
    -------
    observation, trends
        XML fragments (each ending with newline when non-empty).
    """
    if ir.get("nil"):
        return f'  <iwxxm:observation nilReason="{NIL_MISSING}"/>\n', ""

    cavok = bool(ir.get("cavok"))
    cavok_attr = "true" if cavok else "false"
    vis_block = ""
    rvr_block = ""
    wx_block = ""
    cloud = ""
    recent = ""
    if ir.get("ca_minimal_observation"):
        cavok_attr = "false"
    elif not cavok:
        vis_block = visibility_block(ir)
        rvr_block = runway_range_block(ir)
        wx_block = present_weather_block(ir)
        cloud = cloud_block(ir)
    recent = recent_weather_block(ir)

    if ir.get("temp_not_observable"):
        temp_xml = f'      <iwxxm:airTemperature uom="N/A" xsi:nil="true" nilReason="{NIL_NOT_OBS}"/>\n'
    elif ir.get("temp_missing"):
        temp_xml = f'      <iwxxm:airTemperature uom="N/A" xsi:nil="true" nilReason="{NIL_MISSING}"/>\n'
    else:
        temp_xml = f'      <iwxxm:airTemperature uom="Cel">{format_celsius(ir["temp_c"])}</iwxxm:airTemperature>\n'
    if ir.get("dewpoint_not_observable"):
        dew_xml = f'      <iwxxm:dewpointTemperature uom="N/A" xsi:nil="true" nilReason="{NIL_NOT_OBS}"/>\n'
    elif ir.get("dewpoint_missing"):
        dew_xml = f'      <iwxxm:dewpointTemperature uom="N/A" xsi:nil="true" nilReason="{NIL_MISSING}"/>\n'
    else:
        dew_xml = f'      <iwxxm:dewpointTemperature uom="Cel">{format_celsius(ir["dewpoint_c"])}</iwxxm:dewpointTemperature>\n'
    if ir.get("qnh_not_observable"):
        qnh_xml = f'      <iwxxm:qnh uom="N/A" xsi:nil="true" nilReason="{NIL_NOT_OBS}"/>\n'
    elif ir.get("qnh_missing"):
        qnh_xml = f'      <iwxxm:qnh uom="N/A" xsi:nil="true" nilReason="{NIL_MISSING}"/>\n'
    else:
        qnh_xml = f'      <iwxxm:qnh uom="hPa">{format_hectopascals(ir["qnh_hpa"])}</iwxxm:qnh>\n'

    observation = f"""  <iwxxm:observation>
    <iwxxm:MeteorologicalAerodromeObservation gml:id="obs.1" cloudAndVisibilityOK="{cavok_attr}">
{temp_xml}{dew_xml}{qnh_xml}{surface_wind_xml(ir)}{vis_block}{rvr_block}{wx_block}{cloud}{recent}{wind_shear_block(ir)}{sea_block(ir)}    </iwxxm:MeteorologicalAerodromeObservation>
  </iwxxm:observation>
"""
    return observation, trend_forecasts(ir)


def emit_metar_speci_annex3(
    ir: dict[str, Any],
    *,
    product: str,
    iwxxm_version: str,
) -> str:
    """
    Emit a full IWXXM METAR/SPECI document for the annex3 profile.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed METAR/SPECI IR.

    product : str
        ``METAR`` or ``SPECI``.

    iwxxm_version : str
        Release line (namespace selection).

    Returns
    -------
    str
        IWXXM XML document.
    """
    ns = NAMESPACES.get(iwxxm_version)
    if ns is None:
        raise ValueError(f"unsupported iwxxm_version for annex3 emit: {iwxxm_version}")

    station = str(ir["station"])
    stamp = obs_timestamp(ir)
    root = product.upper()
    gml_id = report_gml_id(ir, root)
    override = ir.get("report_status")
    if override in {"NORMAL", "AMENDMENT", "CORRECTION"}:
        report_status = str(override)
    else:
        report_status = "CORRECTION" if ir.get("correction") else "NORMAL"
    automated = "true" if ir.get("auto") else "false"
    observation, trends = build_observation_and_trends(ir)
    aerodrome = aerodrome_block(station)

    return f"""<?xml version="1.0" encoding="UTF-8"?>
<iwxxm:{root} xmlns:iwxxm="{ns}"
    xmlns:xlink="http://www.w3.org/1999/xlink"
    xmlns:gml="http://www.opengis.net/gml/3.2"
    xmlns:aixm="http://www.aixm.aero/schema/5.1.1"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    gml:id="{gml_id}"
    reportStatus="{report_status}"
    permissibleUsage="OPERATIONAL"
    automatedStation="{automated}">
  <iwxxm:issueTime>
    <gml:TimeInstant gml:id="t.issue">
      <gml:timePosition>{stamp}</gml:timePosition>
    </gml:TimeInstant>
  </iwxxm:issueTime>
{aerodrome}  <iwxxm:observationTime>
    <gml:TimeInstant gml:id="t.obs">
      <gml:timePosition>{stamp}</gml:timePosition>
    </gml:TimeInstant>
  </iwxxm:observationTime>
{observation}{trends}</iwxxm:{root}>
"""


__all__ = ["build_observation_and_trends", "emit_metar_speci_annex3"]
