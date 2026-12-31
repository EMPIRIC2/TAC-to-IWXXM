"""Write the observed or forecast areas of a SIGMET."""

from __future__ import annotations

from typing import Any, cast
from xml.sax.saxutils import escape

from tac2iwxxm.profiles.annex3_emit.sigmet.geometry import sigmet_geometry_xml
from tac2iwxxm.profiles.annex3_emit.sigmet.hazard_times import time_near_validity_start
from tac2iwxxm.profiles.annex3_emit.sigmet.motion import sigmet_motion_xml
from tac2iwxxm.profiles.annex3_emit.sigmet.wmo_examples import wmo_va_eggx_geometry
from tac2iwxxm.profiles.code_lists import WMO_MULTI_VA_FCST_TIME_ID, WMO_MULTI_VA_OBS_TIME_ID


def sigmet_location_analysis_xml(
    loc: dict[str, Any],
    *,
    fir: str,
    index: int,
    issue: str,
    begin: str,
    end: str,
    wmo_multi_location_va_ring: bool = False,
    wmo_va_eggx_ring: bool = False,
) -> str:
    """
    Write the observed and forecast area of one location of a SIGMET.

    Parameters
    ----------
    loc : dict[str, Any]
        Values read for this location.
    fir : str
        Location indicator of the flight information region.
    index : int
        Number of the location, from 0.
    issue : str
        Issue time.
    begin : str
        Start of the valid period.
    end : str
        End of the valid period.
    wmo_multi_location_va_ring : bool, optional
        True to write the points as the WMO example with two locations does.
    wmo_va_eggx_ring : bool, optional
        True to write the points as the WMO example for EGGX does.

    Returns
    -------
    str
        XML text.

    Examples
    --------
    >>> xml = sigmet_location_analysis_xml(
    ...     {"geometry": {"kind": "point", "lat": 10.0, "lon": -60.0}},
    ...     fir="TTZP",
    ...     index=0,
    ...     issue="2026-12-30T10:00:00Z",
    ...     begin="2026-12-30T10:00:00Z",
    ...     end="2026-12-30T14:00:00Z",
    ... )
    >>> "NO_CHANGE" in xml
    True
    """
    suffix = f"{fir.lower()}.{index}"
    intensity = str(loc.get("intensity_change", "NO_CHANGE"))
    obs_geometry_override = cast(dict[str, Any], loc["geometry"])
    if wmo_va_eggx_ring:
        obs_geometry_override = wmo_va_eggx_geometry(obs_geometry_override, reverse=True)
    geometry = sigmet_geometry_xml(
        loc,
        fir=fir,
        gid=suffix,
        geometry=obs_geometry_override,
        wmo_multi_location_va_ring=wmo_multi_location_va_ring,
    )
    obs_time = time_near_validity_start(begin, str(loc.get("obs_hhmm") or begin[11:13] + begin[14:16]))
    # WMO multi-location VA: materialize OBS/FCST instants once; later collections
    # xlink:href them (vendor density canonical empty phenomenonTime).
    reuse_times = wmo_multi_location_va_ring and index > 0
    if reuse_times:
        obs_phenomenon_time = f'<iwxxm:phenomenonTime xlink:href="#{WMO_MULTI_VA_OBS_TIME_ID}"/>'
    elif wmo_multi_location_va_ring:
        obs_phenomenon_time = f"""<iwxxm:phenomenonTime>
            <gml:TimeInstant gml:id="{WMO_MULTI_VA_OBS_TIME_ID}">
              <gml:timePosition>{obs_time}</gml:timePosition>
            </gml:TimeInstant>
          </iwxxm:phenomenonTime>"""
    else:
        obs_phenomenon_time = f"""<iwxxm:phenomenonTime>
            <gml:TimeInstant gml:id="t.obs.{suffix}">
              <gml:timePosition>{obs_time}</gml:timePosition>
            </gml:TimeInstant>
          </iwxxm:phenomenonTime>"""
    forecast_xml = ""
    forecast_raw = loc.get("forecast")
    if isinstance(forecast_raw, dict):
        forecast = cast(dict[str, Any], forecast_raw)
        fcst_geometry: dict[str, Any] | None = forecast.get("geometry") or ({} if forecast.get("no_va_exp") else None)
        if wmo_va_eggx_ring and fcst_geometry:
            fcst_geometry = wmo_va_eggx_geometry(fcst_geometry)
        if isinstance(fcst_geometry, dict):
            fcst_time = time_near_validity_start(begin, str(forecast["hhmm"]), after=True)
            fcst_geom = sigmet_geometry_xml(
                forecast,
                fir=fir,
                gid=f"{suffix}.fcst",
                geometry=fcst_geometry or None,
                wmo_multi_location_va_ring=wmo_multi_location_va_ring,
            )
            if reuse_times:
                fcst_phenomenon_time = f'<iwxxm:phenomenonTime xlink:href="#{WMO_MULTI_VA_FCST_TIME_ID}"/>'
            elif wmo_multi_location_va_ring:
                fcst_phenomenon_time = f"""<iwxxm:phenomenonTime>
            <gml:TimeInstant gml:id="{WMO_MULTI_VA_FCST_TIME_ID}">
              <gml:timePosition>{fcst_time}</gml:timePosition>
            </gml:TimeInstant>
          </iwxxm:phenomenonTime>"""
            else:
                fcst_phenomenon_time = f"""<iwxxm:phenomenonTime>
            <gml:TimeInstant gml:id="t.fcst.{suffix}">
              <gml:timePosition>{fcst_time}</gml:timePosition>
            </gml:TimeInstant>
          </iwxxm:phenomenonTime>"""
            # Vendor multi-location VA uses approximateLocation; VA-EGGX omits it (#856).
            approx_attr = "" if wmo_va_eggx_ring else ' approximateLocation="true"'
            forecast_xml = f"""
      <iwxxm:forecastPositionAnalysis>
        <iwxxm:SIGMETPositionCollection gml:id="fcst.{suffix}">
          {fcst_phenomenon_time}
          <iwxxm:member>
            <iwxxm:SIGMETPosition gml:id="pos.{suffix}"{approx_attr}>{fcst_geom}
            </iwxxm:SIGMETPosition>
          </iwxxm:member>
        </iwxxm:SIGMETPositionCollection>
      </iwxxm:forecastPositionAnalysis>"""

    return f"""  <iwxxm:analysisCollection>
    <iwxxm:analysisAndForecastPositionAnalysis gml:id="analysis.{suffix}">
      <iwxxm:analysis>
        <iwxxm:SIGMETEvolvingConditionCollection gml:id="evolving.{suffix}" timeIndicator="OBSERVATION">
          {obs_phenomenon_time}
          <iwxxm:member>
            <iwxxm:SIGMETEvolvingCondition gml:id="cond.{suffix}" intensityChange="{escape(intensity)}">{geometry}{sigmet_motion_xml(loc)}
            </iwxxm:SIGMETEvolvingCondition>
          </iwxxm:member>
        </iwxxm:SIGMETEvolvingConditionCollection>
      </iwxxm:analysis>{forecast_xml}
    </iwxxm:analysisAndForecastPositionAnalysis>
  </iwxxm:analysisCollection>
"""


def sigmet_forecast_position_xml(ir: dict[str, Any], *, fir: str, begin: str) -> str:
    """
    Forecast position of an area at the time given by ``FCST AT``.

    Parameters
    ----------
    ir : dict[str, Any]
        Hazard intermediate representation.
    fir : str
        Region indicator, used in the identifiers.
    begin : str
        Start of validity.

    Returns
    -------
    str
        ``forecastPositionAnalysis`` element, or ``""``.
    """
    forecast_raw = ir.get("forecast_position")
    if not isinstance(forecast_raw, dict):
        return ""
    forecast = cast(dict[str, Any], forecast_raw)
    geometry = sigmet_geometry_xml(forecast, fir=fir, gid=f"{fir.lower()}.fcst")
    return f"""
      <iwxxm:forecastPositionAnalysis>
        <iwxxm:SIGMETPositionCollection gml:id="fcst.{fir.lower()}">
          <iwxxm:phenomenonTime>
            <gml:TimeInstant gml:id="t.fcst.{fir.lower()}">
              <gml:timePosition>{time_near_validity_start(begin, str(forecast["hhmm"]), after=True)}</gml:timePosition>
            </gml:TimeInstant>
          </iwxxm:phenomenonTime>
          <iwxxm:member>
            <iwxxm:SIGMETPosition gml:id="pos.{fir.lower()}">{geometry}
            </iwxxm:SIGMETPosition>
          </iwxxm:member>
        </iwxxm:SIGMETPositionCollection>
      </iwxxm:forecastPositionAnalysis>"""


def sigmet_moved_to_fir_xml(ir: dict[str, Any]) -> str:
    """
    Region that the volcanic ash moved to, for a cancellation.

    Parameters
    ----------
    ir : dict[str, Any]
        Hazard intermediate representation.

    Returns
    -------
    str
        ``volcanicAshMovedToFIR`` element, or ``""``.
    """
    fir = ir.get("va_moved_to_fir")
    if not fir:
        return ""
    slug = escape(str(fir))
    return f"""  <iwxxm:volcanicAshMovedToFIR>
    <aixm:Airspace gml:id="as.moved.{slug.lower()}">
      <aixm:timeSlice>
        <aixm:AirspaceTimeSlice gml:id="as.moved.ts.{slug.lower()}">
          <gml:validTime/>
          <aixm:interpretation>SNAPSHOT</aixm:interpretation>
          <aixm:type>FIR</aixm:type>
          <aixm:designator>{slug}</aixm:designator>
        </aixm:AirspaceTimeSlice>
      </aixm:timeSlice>
    </aixm:Airspace>
  </iwxxm:volcanicAshMovedToFIR>
"""


__all__ = ["sigmet_forecast_position_xml", "sigmet_location_analysis_xml", "sigmet_moved_to_fir_xml"]
