"""Write the trend forecasts."""

from __future__ import annotations

from typing import Any, cast
from xml.sax.saxutils import escape

from tac2iwxxm.profiles.annex3.clouds import cloud_layer_xml, vertical_visibility_xml
from tac2iwxxm.profiles.annex3.namespaces import NIL_MISSING, NIL_NCD, NIL_NOSIG, NIL_NSC, WX_HREF
from tac2iwxxm.profiles.annex3.units import speed_xml


def _trend_phenomenon_time(trend: dict[str, Any], idx: int) -> str:
    """
    Internal helper ``_trend_phenomenon_time``.

    Parameters
    ----------
    trend : dict[str, Any]
        Argument ``trend``.

    idx : int
        Argument ``idx``.

    Returns
    -------
    str
        Return value.
    """
    if trend.get("phenomenon_begin") and trend.get("phenomenon_end"):
        return f"""      <iwxxm:phenomenonTime>
        <gml:TimePeriod gml:id="t.trend.{idx}">
          <gml:beginPosition>{trend["phenomenon_begin"]}</gml:beginPosition>
          <gml:endPosition>{trend["phenomenon_end"]}</gml:endPosition>
        </gml:TimePeriod>
      </iwxxm:phenomenonTime>"""
    if trend.get("phenomenon_at"):
        return f"""      <iwxxm:phenomenonTime>
        <gml:TimeInstant gml:id="t.trend.{idx}">
          <gml:timePosition>{trend["phenomenon_at"]}</gml:timePosition>
        </gml:TimeInstant>
      </iwxxm:phenomenonTime>"""
    return f'      <iwxxm:phenomenonTime nilReason="{NIL_MISSING}"/>'


def _trend_weather_block(trend: dict[str, Any]) -> str:
    """
    Internal helper ``_trend_weather_block``.

    Parameters
    ----------
    trend : dict[str, Any]
        Argument ``trend``.

    Returns
    -------
    str
        Return value.
    """
    if trend.get("weather_nsw"):
        return f'\n      <iwxxm:weather nilReason="{NIL_NSC}"/>'
    codes_raw = trend.get("weather")
    if not isinstance(codes_raw, list):
        return ""
    parts: list[str] = []
    for raw_code in cast(list[Any], codes_raw):
        href = escape(WX_HREF.format(code=str(raw_code)))
        parts.append(f'\n      <iwxxm:weather xlink:href="{href}"/>')
    return "".join(parts)


def trend_forecasts(ir: dict[str, Any]) -> str:
    """
    Write each trend forecast.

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
    >>> trend_forecasts({"nosig": True}).strip()
    '<iwxxm:trendForecast nilReason="http://codes.wmo.int/common/nil/noSignificantChange"/>'
    """
    parts: list[str] = []
    forecasts_raw = ir.get("trend_forecasts")
    forecasts: list[dict[str, Any]] = []
    if isinstance(forecasts_raw, list) and forecasts_raw:
        forecasts.extend(
            cast(dict[str, Any], item) for item in cast(list[Any], forecasts_raw) if isinstance(item, dict)
        )
    else:
        # Legacy F20 path: nosig + single tempo_trend.
        if ir.get("nosig") and not forecasts:
            parts.append(f'  <iwxxm:trendForecast nilReason="{NIL_NOSIG}"/>\n')
        tempo_raw = ir.get("tempo_trend")
        if isinstance(tempo_raw, dict):
            forecasts = [cast(dict[str, Any], tempo_raw)]

    for idx, trend in enumerate(forecasts, start=1):
        if trend.get("nil_nosig"):
            parts.append(f'  <iwxxm:trendForecast nilReason="{NIL_NOSIG}"/>\n')
            continue
        indicator = str(trend.get("change_indicator") or "TEMPORARY_FLUCTUATIONS")
        cavok = bool(trend.get("cavok"))
        cavok_attr = ' cloudAndVisibilityOK="true"' if cavok else ' cloudAndVisibilityOK="false"'
        # Second METAR BECMG AT1800 omits cloudAndVisibilityOK in vendor - keep false when weather/vis present.
        if indicator == "BECOMING" and trend.get("weather_nsw") and not trend.get("cloud_nsc"):
            # Vendor metar-A3-1 second trend has no cloudAndVisibilityOK attribute.
            cavok_attr = ""

        phen = _trend_phenomenon_time(trend, idx)
        time_ind = ""
        if trend.get("time_indicator"):
            time_ind = f"\n      <iwxxm:timeIndicator>{trend['time_indicator']}</iwxxm:timeIndicator>"

        vis = ""
        if trend.get("visibility_m") is not None:
            vis = f'\n      <iwxxm:prevailingVisibility uom="m">{trend["visibility_m"]}</iwxxm:prevailingVisibility>'
            if trend.get("visibility_above"):
                vis += "\n      <iwxxm:prevailingVisibilityOperator>ABOVE</iwxxm:prevailingVisibilityOperator>"
            elif trend.get("visibility_below"):
                vis += "\n      <iwxxm:prevailingVisibilityOperator>BELOW</iwxxm:prevailingVisibilityOperator>"

        weather = _trend_weather_block(trend)
        cloud = _trend_cloud_block(trend, idx)
        wind = _trend_wind_block(trend)

        parts.append(
            f"""  <iwxxm:trendForecast>
    <iwxxm:MeteorologicalAerodromeTrendForecast gml:id="trend.{idx}" changeIndicator="{indicator}"{cavok_attr}>
{phen}{time_ind}{vis}{wind}{weather}{cloud}
    </iwxxm:MeteorologicalAerodromeTrendForecast>
  </iwxxm:trendForecast>
"""
        )
    return "".join(parts)


def _trend_cloud_block(trend: dict[str, Any], idx: int) -> str:
    """
    Write the cloud of one trend.

    Parameters
    ----------
    trend : dict[str, Any]
        Trend fields.
    idx : int
        Number of the trend.

    Returns
    -------
    str
        ``iwxxm:cloud`` that starts with a line break, or an empty string.
    """
    if trend.get("cloud_nsc") or trend.get("ncd"):
        return f'\n      <iwxxm:cloud nilReason="{NIL_NSC if trend.get("cloud_nsc") else NIL_NCD}"/>'
    layers = cast(list[dict[str, Any]], trend.get("clouds") or [])
    inner = vertical_visibility_xml(trend) or "\n".join(cloud_layer_xml(layer) for layer in layers)
    if not inner:
        return ""
    return f"""
      <iwxxm:cloud>
        <iwxxm:AerodromeCloudForecast gml:id="cloud.trend.{idx}">
{inner}
        </iwxxm:AerodromeCloudForecast>
      </iwxxm:cloud>"""


def _trend_wind_block(trend: dict[str, Any]) -> str:
    """
    Write the wind of one trend.

    Parameters
    ----------
    trend : dict[str, Any]
        Trend fields.

    Returns
    -------
    str
        ``iwxxm:surfaceWind`` that starts with a line break, or an empty string.
    """
    if trend.get("wind_speed_kt") is None:
        return ""
    direction = (
        f'\n          <iwxxm:meanWindDirection uom="deg">{trend["wind_dir_deg"]}</iwxxm:meanWindDirection>'
        if trend.get("wind_dir_deg") is not None
        else ""
    )
    speed = speed_xml(trend, "meanWindSpeed", "speed")
    gust = speed_xml(trend, "windGustSpeed", "gust")
    return f"""
      <iwxxm:surfaceWind>
        <iwxxm:AerodromeSurfaceWindTrendForecast>{direction}{speed}{gust}
        </iwxxm:AerodromeSurfaceWindTrendForecast>
      </iwxxm:surfaceWind>"""


__all__ = ["trend_forecasts"]
