"""Split part body (exec'd into package namespace): parts that several groups share."""

from __future__ import annotations


def _runway_xml(runway: str, key: str) -> str:
    """
    Return the ``iwxxm:runway`` of a visual range or of a wind shear.

    Parameters
    ----------
    runway : str
        Runway designator.
    key : str
        Text that makes the identifiers unique in the report.

    Returns
    -------
    str
        One ``iwxxm:runway`` element.
    """
    rwy = escape(runway)
    return f"""          <iwxxm:runway>
            <aixm:RunwayDirection gml:id="rwy.{key}">
              <aixm:timeSlice>
                <aixm:RunwayDirectionTimeSlice gml:id="rwy.ts.{key}">
                  <gml:validTime/>
                  <aixm:interpretation>SNAPSHOT</aixm:interpretation>
                  <aixm:designator>{rwy}</aixm:designator>
                </aixm:RunwayDirectionTimeSlice>
              </aixm:timeSlice>
            </aixm:RunwayDirection>
          </iwxxm:runway>
"""


def _wind_shear_block(ir: dict[str, Any]) -> str:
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
        inner = "".join(_runway_xml(runway, f"ws.{idx}") for idx, runway in enumerate(runways, start=1))
        shear = f"        <iwxxm:AerodromeWindShear>\n{inner}        </iwxxm:AerodromeWindShear>\n"
    return f"      <iwxxm:windShear>\n{shear}      </iwxxm:windShear>\n"


def _sea_block(ir: dict[str, Any]) -> str:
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
        else f'<iwxxm:seaSurfaceTemperature uom="Cel">{_fmt_cel(sea["temp_c"])}</iwxxm:seaSurfaceTemperature>'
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


def _cloud_layer_xml(layer: dict[str, Any], *, extension: str = "") -> str:
    """
    Write one cloud layer of an observation or of a trend.

    Parameters
    ----------
    layer : dict[str, Any]
        Amount, base and type. A ``..._not_observable`` flag gives a nil.
    extension : str, optional
        National extension of the layer.

    Returns
    -------
    str
        One ``iwxxm:layer`` element.
    """
    if layer.get("amount_not_observable"):
        amount = f'<iwxxm:amount xsi:nil="true" nilReason="{NIL_NOT_OBS}"/>'
    else:
        amount = f'<iwxxm:amount xlink:href="{escape(CLOUD_HREF.format(amt=layer["amount"]))}"/>'
    if layer.get("base_not_observable"):
        base = f'<iwxxm:base uom="N/A" xsi:nil="true" nilReason="{NIL_NOT_OBS}"/>'
    elif layer.get("base_inapplicable"):
        base = f'<iwxxm:base uom="N/A" xsi:nil="true" nilReason="{NIL_INAPPLICABLE}"/>'
    else:
        base = f'<iwxxm:base uom="[ft_i]">{layer["base_ft"]}</iwxxm:base>'
    kind = ""
    if layer.get("cloud_type_not_observable"):
        kind = f'\n              <iwxxm:cloudType xsi:nil="true" nilReason="{NIL_NOT_OBS}"/>'
    elif layer.get("cloud_type"):
        href = escape(CLOUD_TYPE_HREF.format(ctype=str(layer["cloud_type"])))
        kind = f'\n              <iwxxm:cloudType xlink:href="{href}"/>'
    ext = f"\n{extension}" if extension else ""
    return f"""          <iwxxm:layer>
            <iwxxm:CloudLayer>
              {amount}
              {base}{kind}{ext}
            </iwxxm:CloudLayer>
          </iwxxm:layer>"""


def _vertical_visibility_xml(sky: dict[str, Any]) -> str:
    """
    Write the vertical visibility of an observation or of a trend.

    Parameters
    ----------
    sky : dict[str, Any]
        Observation or trend.

    Returns
    -------
    str
        One ``iwxxm:verticalVisibility`` element, or an empty string.
    """
    if sky.get("vertical_visibility_not_observable"):
        return f'          <iwxxm:verticalVisibility uom="N/A" xsi:nil="true" nilReason="{NIL_NOT_OBS}"/>'
    if sky.get("vertical_visibility_ft") is None:
        return ""
    return (
        f'          <iwxxm:verticalVisibility uom="[ft_i]">{sky["vertical_visibility_ft"]}</iwxxm:verticalVisibility>'
    )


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
    inner = _vertical_visibility_xml(trend) or "\n".join(_cloud_layer_xml(layer) for layer in layers)
    if not inner:
        return ""
    return f"""
      <iwxxm:cloud>
        <iwxxm:AerodromeCloudForecast gml:id="cloud.trend.{idx}">
{inner}
        </iwxxm:AerodromeCloudForecast>
      </iwxxm:cloud>"""


def _speed_xml(wind: dict[str, Any], element: str, key: str, *, one_decimal: bool = False) -> str:
    """
    Write one wind speed and its operator.

    Parameters
    ----------
    wind : dict[str, Any]
        Observation or trend with the wind.
    element : str
        ``meanWindSpeed`` or ``windGustSpeed``.
    key : str
        ``speed`` or ``gust``.
    one_decimal : bool, optional
        Write a whole number with one decimal too.

    Returns
    -------
    str
        The elements, each after a line break, or an empty string.
    """
    if key == "speed" and wind.get("wind_speed_not_observable"):
        return f'\n          <iwxxm:{element} uom="N/A" xsi:nil="true" nilReason="{NIL_NOT_OBS}"/>'
    metres = wind.get(f"wind_{key}_mps")
    value = metres if metres is not None else wind.get(f"wind_{key}_kt")
    if value is None:
        return ""
    uom = "[kn_i]" if metres is None else "m/s"
    text = _fmt_speed(value, force_one_decimal=one_decimal)
    above = f"\n          <iwxxm:{element}Operator>ABOVE</iwxxm:{element}Operator>"
    return (
        f'\n          <iwxxm:{element} uom="{uom}">{text}</iwxxm:{element}>'
        f"{above if wind.get(f'wind_{key}_above') else ''}"
    )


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
    speed = _speed_xml(trend, "meanWindSpeed", "speed")
    gust = _speed_xml(trend, "windGustSpeed", "gust")
    return f"""
      <iwxxm:surfaceWind>
        <iwxxm:AerodromeSurfaceWindTrendForecast>{direction}{speed}{gust}
        </iwxxm:AerodromeSurfaceWindTrendForecast>
      </iwxxm:surfaceWind>"""
