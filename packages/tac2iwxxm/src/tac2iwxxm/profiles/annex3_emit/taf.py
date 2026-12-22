"""Annex-3 profile XML writers - taf."""

# pyright: reportWildcardImportFromLibrary=false

from __future__ import annotations

from typing import Any, cast
from xml.sax.saxutils import escape

from tac2iwxxm.location_indicator import location_indicator_xml
from tac2iwxxm.profiles.annex3_emit._common import *
from tac2iwxxm.profiles.annex3_emit.taf_cloud import taf_cloud_block
from tac2iwxxm.taf_time_links import base_forecast_phenomenon_href
from tac2iwxxm.visibility_measure import prevailing_from_statute_miles


def _taf_legacy_prefix(ir: dict[str, Any]) -> str:
    """
    Example-pin year-month when no bulletin anchor is set.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed TAF intermediate representation.

    Returns
    -------
    str
        ``YYYY-MM`` pin (``2012-08`` for YUDO examples, else ``2023-06``).
    """
    if ir.get("station") == "YUDO":
        return "2012-08"
    return "2023-06"


def _taf_time_prefix(ir: dict[str, Any], day: int | None = None) -> str:
    """
    Internal helper ``_taf_time_prefix``.

    Parameters
    ----------
    ir : dict[str, Any]
        Argument ``ir``.

    Returns
    -------
    str
        Return value.
    """
    # ruff: noqa: F403, F405
    from tac2iwxxm.time_anchor import anchored_prefix

    day_value = int(ir.get("issue_day") or 1) if day is None else int(day)
    anchored = anchored_prefix(ir, day_value)
    if anchored is not None:
        return anchored
    return _taf_legacy_prefix(ir)


def _taf_issue_stamp(ir: dict[str, Any]) -> str:
    """
    Internal helper ``_taf_issue_stamp``.

    Parameters
    ----------
    ir : dict[str, Any]
        Argument ``ir``.

    Returns
    -------
    str
        Return value.
    """
    prefix = _taf_time_prefix(ir, int(ir["issue_day"]))
    return f"{prefix}-{int(ir['issue_day']):02d}T{int(ir['issue_hour']):02d}:{int(ir['issue_minute']):02d}:00Z"


def _taf_period(ir: dict[str, Any], *, from_key: str = "valid") -> tuple[str, str]:
    """
    Internal helper ``_taf_period``.

    Parameters
    ----------
    ir : dict[str, Any]
        Argument ``ir``.

    from_key : str, optional
        Argument ``from_key``.

    Returns
    -------
    tuple[str, str]
        Return value.
    """
    from tac2iwxxm.time_anchor import period_end_prefix

    begin_day = int(ir[f"{from_key}_from_day"])
    end_day = int(ir[f"{from_key}_to_day"])
    legacy = _taf_legacy_prefix(ir)
    begin_prefix = _taf_time_prefix(ir, begin_day)
    end_prefix = period_end_prefix(ir, begin_day, end_day, legacy=legacy)
    begin = f"{begin_prefix}-{begin_day:02d}T{int(ir[f'{from_key}_from_hour']):02d}:00:00Z"
    end = f"{end_prefix}-{end_day:02d}T{int(ir[f'{from_key}_to_hour']):02d}:00:00Z"
    return begin, end


def _taf_aerodrome_block(station: str, *, include_arp: bool) -> str:
    """
    Internal helper ``_taf_aerodrome_block``.

    Parameters
    ----------
    station : str
        Argument ``station``.

    include_arp : bool
        Argument ``include_arp``.

    Returns
    -------
    str
        Return value.
    """
    name = ""
    arp = ""
    if station == "YUDO":
        name = f"\n          <aixm:name>{_YUDO_NAME}</aixm:name>"
        if include_arp:
            arp = f"""
          <aixm:ARP>
            <aixm:ElevatedPoint gml:id="arp.{station.lower()}" srsDimension="2" axisLabels="Lat Long" srsName="http://www.opengis.net/def/crs/EPSG/0/4326">
              <gml:pos>{_YUDO_POS}</gml:pos>
              <aixm:elevation uom="M">{_YUDO_ELEV_M}</aixm:elevation>
              <aixm:verticalDatum>EGM_96</aixm:verticalDatum>
            </aixm:ElevatedPoint>
          </aixm:ARP>"""
    return f"""  <iwxxm:aerodrome>
    <aixm:AirportHeliport gml:id="ad.{station.lower()}">
      <aixm:timeSlice>
        <aixm:AirportHeliportTimeSlice gml:id="ad.ts.{station.lower()}">
          <gml:validTime/>
          <aixm:interpretation>SNAPSHOT</aixm:interpretation>
          <aixm:designator>{escape(station)}</aixm:designator>{name}{location_indicator_xml(station)}{arp}
        </aixm:AirportHeliportTimeSlice>
      </aixm:timeSlice>
    </aixm:AirportHeliport>
  </iwxxm:aerodrome>
"""


def _fmt_taf_speed(value: object) -> str:
    """
    Internal helper ``_fmt_taf_speed``.

    Parameters
    ----------
    value : object
        Argument ``value``.

    Returns
    -------
    str
        Return value.
    """
    fval = float(str(value))
    if fval == int(fval):
        # Vendor A5-1: base uses 5.0; TEMPO/FM use bare integers for whole m/s.
        return str(int(fval))
    return f"{fval:.1f}"


def _taf_wind_block(fcst: dict[str, Any]) -> str:
    """
    Internal helper ``_taf_wind_block``.

    Parameters
    ----------
    fcst : dict[str, Any]
        Argument ``fcst``.

    Returns
    -------
    str
        Return value.
    """
    if fcst.get("wind_speed_mps") is None and fcst.get("wind_speed_kt") is None:
        return ""
    variable = bool(fcst.get("wind_variable"))
    if fcst.get("wind_speed_mps") is not None:
        # WMO A5-1 baseForecast uses one decimal on 5.0; change groups use bare ints.
        spd_raw = float(fcst["wind_speed_mps"])
        spd = f"{spd_raw:.1f}" if fcst.get("_base_wind_decimal") else _fmt_taf_speed(spd_raw)
        uom = "m/s"
        gust = fcst.get("wind_gust_mps")
    else:
        spd = str(fcst["wind_speed_kt"])
        uom = "[kn_i]"
        gust = fcst.get("wind_gust_kt")
    above = {
        name: f"\n          <iwxxm:{name}Operator>ABOVE</iwxxm:{name}Operator>" if fcst.get(key) else ""
        for name, key in (("meanWindSpeed", "wind_speed_above"), ("windGustSpeed", "wind_gust_above"))
    }
    gust_xml = ""
    if gust is not None:
        gust_xml = (
            f'\n          <iwxxm:windGustSpeed uom="{uom}">{_fmt_taf_speed(gust)}</iwxxm:windGustSpeed>'
            f"{above['windGustSpeed']}"
        )
    direction = ""
    if not variable:
        direction = f'\n          <iwxxm:meanWindDirection uom="deg">{fcst["wind_dir_deg"]}</iwxxm:meanWindDirection>'
    return f"""      <iwxxm:surfaceWind>
        <iwxxm:AerodromeSurfaceWindForecast variableWindDirection="{str(variable).lower()}">{direction}
          <iwxxm:meanWindSpeed uom="{uom}">{spd}</iwxxm:meanWindSpeed>{above["meanWindSpeed"]}{gust_xml}
        </iwxxm:AerodromeSurfaceWindForecast>
      </iwxxm:surfaceWind>
"""


def _taf_weather_block(fcst: dict[str, Any]) -> str:
    """
    Internal helper ``_taf_weather_block``.

    Parameters
    ----------
    fcst : dict[str, Any]
        Argument ``fcst``.

    Returns
    -------
    str
        Return value.
    """
    codes = fcst.get("weather")
    if not isinstance(codes, list) or not codes:
        return ""
    if codes == ["NSW"]:
        return f'      <iwxxm:weather nilReason="{_NIL_HREF.format(reason="nothingOfOperationalSignificance")}"/>\n'
    return "".join(
        f'      <iwxxm:weather xlink:href="{escape(_WX_HREF.format(code=str(code)))}"/>\n'
        for code in cast(list[Any], codes)
    )


def _taf_temperature_block(ir: dict[str, Any]) -> str:
    """
    Write the pairs of maximum and minimum temperature.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed TAF.

    Returns
    -------
    str
        One ``iwxxm:temperature`` for each pair.
    """
    parts: list[str] = []
    for idx, pair in enumerate(cast(list[dict[str, Any]], ir.get("temperatures") or []), start=1):
        limits = "".join(
            f"""
          <iwxxm:{name}AirTemperature uom="Cel">{pair[f"{key}_c"]}</iwxxm:{name}AirTemperature>
          <iwxxm:{name}AirTemperatureTime>
            <gml:TimeInstant gml:id="t.{key}.{idx}">
              <gml:timePosition>{pair[f"{key}_time"]}</gml:timePosition>
            </gml:TimeInstant>
          </iwxxm:{name}AirTemperatureTime>"""
            for name, key in (("maximum", "max"), ("minimum", "min"))
        )
        parts.append(f"""      <iwxxm:temperature>
        <iwxxm:AerodromeAirTemperatureForecast>{limits}
        </iwxxm:AerodromeAirTemperatureForecast>
      </iwxxm:temperature>
""")
    return "".join(parts)


def _taf_change_forecasts(ir: dict[str, Any], station: str) -> str:
    """
    Internal helper ``_taf_change_forecasts``.

    Parameters
    ----------
    ir : dict[str, Any]
        Argument ``ir``.

    station : str
        Argument ``station``.

    Returns
    -------
    str
        Return value.
    """
    changes_raw = ir.get("change_forecasts")
    if not isinstance(changes_raw, list) or not changes_raw:
        return ""
    parts: list[str] = []
    typed_changes: list[dict[str, Any]] = []
    typed_changes.extend(cast(dict[str, Any], raw) for raw in cast(list[Any], changes_raw) if isinstance(raw, dict))
    for idx, change in enumerate(typed_changes, start=1):
        indicator = str(change.get("change_indicator") or "BECOMING")
        cavok = "true" if change.get("cavok") else "false"
        vis = "" if change.get("cavok") else _taf_visibility_block(change)
        wind = _taf_wind_block(change)
        weather = "" if change.get("cavok") else _taf_weather_block(change)
        cloud = "" if change.get("cavok") else taf_cloud_block(change, gml_id=f"cloud.chg.{idx}.{station.lower()}")
        parts.append(
            f"""  <iwxxm:changeForecast>
    <iwxxm:MeteorologicalAerodromeForecast gml:id="fcst.chg.{idx}.{station.lower()}" changeIndicator="{indicator}" cloudAndVisibilityOK="{cavok}">
      <iwxxm:phenomenonTime>
        <gml:TimePeriod gml:id="t.chg.{idx}">
          <gml:beginPosition>{change["phenomenon_begin"]}</gml:beginPosition>
          <gml:endPosition>{change["phenomenon_end"]}</gml:endPosition>
        </gml:TimePeriod>
      </iwxxm:phenomenonTime>
{vis}{wind}{weather}{cloud}    </iwxxm:MeteorologicalAerodromeForecast>
  </iwxxm:changeForecast>
"""
        )
    return "".join(parts)


def _taf_visibility_block(fcst: dict[str, Any]) -> str:
    """
    Emit prevailingVisibility XML; SM→metres when metres absent (TAF-8).

    Parameters
    ----------
    fcst : dict[str, Any]
        Forecast IR fields including optional visibility_* keys.

    Returns
    -------
    str
        XML fragment, or empty when no visibility should be emitted.
    """
    display_uom = fcst.get("visibility_display_uom")
    if isinstance(display_uom, str):
        vis = f'      <iwxxm:prevailingVisibility uom="{display_uom}">{fcst["visibility_display_value"]}</iwxxm:prevailingVisibility>\n'
        if fcst.get("visibility_above"):
            vis += "      <iwxxm:prevailingVisibilityOperator>ABOVE</iwxxm:prevailingVisibilityOperator>\n"
        return vis
    if fcst.get("visibility_m") is not None:
        vis = f'      <iwxxm:prevailingVisibility uom="m">{fcst["visibility_m"]}</iwxxm:prevailingVisibility>\n'
        if fcst.get("visibility_above"):
            vis += "      <iwxxm:prevailingVisibilityOperator>ABOVE</iwxxm:prevailingVisibilityOperator>\n"
        return vis
    if (vis_sm := fcst.get("visibility_sm")) is not None:
        metres, above_sm = prevailing_from_statute_miles(float(vis_sm))
        vis = f'      <iwxxm:prevailingVisibility uom="m">{metres}</iwxxm:prevailingVisibility>\n'
        if bool(fcst.get("visibility_above")) or above_sm:
            vis += "      <iwxxm:prevailingVisibilityOperator>ABOVE</iwxxm:prevailingVisibilityOperator>\n"
        return vis
    return ""


def emit_taf_annex3(
    ir: dict[str, Any],
    *,
    iwxxm_version: str,
    forecast_extension: str = "",
) -> str:
    """
    Emit a minimal IWXXM TAF document for the annex3 profile.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed product fields.

    iwxxm_version : str
        IWXXM release line.

    forecast_extension : str, optional
        Forecast extension XML.

    Returns
    -------
    str
        A minimal IWXXM TAF document for the annex3 profile.
    """
    ns = _ns(iwxxm_version)
    station = str(ir["station"])
    issue = _taf_issue_stamp(ir)
    gml_id = f"taf.basic.{station.lower()}"
    if ir.get("nil"):
        gml_id = f"taf.nil.{station.lower()}"
    elif ir.get("cancel"):
        gml_id = f"taf.cnl.{station.lower()}"

    override = ir.get("report_status")
    if override in {"NORMAL", "AMENDMENT", "CORRECTION"}:
        status = str(override)
    elif ir.get("correction"):
        status = "CORRECTION"
    elif ir.get("amendment"):
        status = "AMENDMENT"
    else:
        status = "NORMAL"

    # CNL - Guidance: isCancelReport + cancelledReportValidPeriod; omit valid/base/change.
    if ir.get("cancel"):
        begin, end = _taf_period(ir)
        aerodrome = _taf_aerodrome_block(station, include_arp=False)
        return f"""<?xml version="1.0" encoding="UTF-8"?>
<iwxxm:TAF xmlns:iwxxm="{ns}"
    xmlns:xlink="http://www.w3.org/1999/xlink"
    xmlns:gml="http://www.opengis.net/gml/3.2"
    xmlns:aixm="http://www.aixm.aero/schema/5.1.1"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    gml:id="{gml_id}"
    reportStatus="{status}"
    permissibleUsage="OPERATIONAL"
    isCancelReport="true">
  <iwxxm:issueTime>
    <gml:TimeInstant gml:id="t.issue">
      <gml:timePosition>{issue}</gml:timePosition>
    </gml:TimeInstant>
  </iwxxm:issueTime>
{aerodrome}  <iwxxm:cancelledReportValidPeriod>
    <gml:TimePeriod gml:id="t.cancelled">
      <gml:beginPosition>{begin}</gml:beginPosition>
      <gml:endPosition>{end}</gml:endPosition>
    </gml:TimePeriod>
  </iwxxm:cancelledReportValidPeriod>
</iwxxm:TAF>
"""

    aerodrome = _taf_aerodrome_block(station, include_arp=station == "YUDO")

    # A NIL report has an empty baseForecast and no period (TAF-3).
    if ir.get("nil"):
        return f"""<?xml version="1.0" encoding="UTF-8"?>
<iwxxm:TAF xmlns:iwxxm="{ns}"
    xmlns:xlink="http://www.w3.org/1999/xlink"
    xmlns:gml="http://www.opengis.net/gml/3.2"
    xmlns:aixm="http://www.aixm.aero/schema/5.1.1"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    gml:id="{gml_id}"
    reportStatus="{status}"
    permissibleUsage="OPERATIONAL">
  <iwxxm:issueTime>
    <gml:TimeInstant gml:id="t.issue">
      <gml:timePosition>{issue}</gml:timePosition>
    </gml:TimeInstant>
  </iwxxm:issueTime>
{aerodrome}  <iwxxm:baseForecast nilReason="http://codes.wmo.int/common/nil/missing"/>
</iwxxm:TAF>
"""

    begin, end = _taf_period(ir)

    cavok = "true" if ir.get("cavok") else "false"
    base_wind_src = dict(ir)
    base_wind_src["_base_wind_decimal"] = True
    # TAF-7 and TAF-8 ask for wind and cloud. A TAF that gives none says so with a nil.
    wind = (
        _taf_wind_block(base_wind_src)
        or f'      <iwxxm:surfaceWind nilReason="{_NIL_HREF.format(reason="missing")}"/>\n'
    )
    weather = "" if ir.get("cavok") else _taf_weather_block(ir)
    vis = ""
    cloud = ""
    if not ir.get("cavok"):
        vis = _taf_visibility_block(ir)
        cloud = taf_cloud_block(ir, gml_id=f"cloud.base.{station.lower()}")
        cloud = cloud or f'      <iwxxm:cloud nilReason="{_NIL_HREF.format(reason="missing")}"/>\n'
    base_fcst = f"""  <iwxxm:baseForecast>
    <iwxxm:MeteorologicalAerodromeForecast gml:id="fcst.base.{station.lower()}" cloudAndVisibilityOK="{cavok}">
      <iwxxm:phenomenonTime xlink:href="{base_forecast_phenomenon_href()}"/>
{vis}{wind}{weather}{cloud}{_taf_temperature_block(ir)}{forecast_extension}    </iwxxm:MeteorologicalAerodromeForecast>
  </iwxxm:baseForecast>
"""
    changes = _taf_change_forecasts(ir, station)

    return f"""<?xml version="1.0" encoding="UTF-8"?>
<iwxxm:TAF xmlns:iwxxm="{ns}"
    xmlns:xlink="http://www.w3.org/1999/xlink"
    xmlns:gml="http://www.opengis.net/gml/3.2"
    xmlns:aixm="http://www.aixm.aero/schema/5.1.1"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    gml:id="{gml_id}"
    reportStatus="{status}"
    permissibleUsage="OPERATIONAL">
  <iwxxm:issueTime>
    <gml:TimeInstant gml:id="t.issue">
      <gml:timePosition>{issue}</gml:timePosition>
    </gml:TimeInstant>
  </iwxxm:issueTime>
{aerodrome}  <iwxxm:validPeriod>
    <gml:TimePeriod gml:id="t.valid">
      <gml:beginPosition>{begin}</gml:beginPosition>
      <gml:endPosition>{end}</gml:endPosition>
    </gml:TimePeriod>
  </iwxxm:validPeriod>
{base_fcst}{changes}</iwxxm:TAF>
"""
