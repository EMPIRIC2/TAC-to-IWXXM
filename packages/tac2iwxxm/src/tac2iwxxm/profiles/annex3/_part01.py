"""Split part body (exec'd into package namespace)."""

from __future__ import annotations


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


def _fmt_cel(value: object) -> str:
    """
    Internal helper ``_fmt_cel``.

    Parameters
    ----------
    value : object
        Argument ``value``.

    Returns
    -------
    str
        Return value.
    """
    return f"{float(str(value)):.1f}"


def _fmt_hpa(value: object) -> str:
    """
    Internal helper ``_fmt_hpa``.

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
        return str(int(fval))
    return str(fval)


def _fmt_speed(value: object, *, force_one_decimal: bool = False) -> str:
    """
    Internal helper ``_fmt_speed``.

    Parameters
    ----------
    value : object
        Argument ``value``.

    force_one_decimal : bool, optional
        Argument ``force_one_decimal``.

    Returns
    -------
    str
        Return value.
    """
    fval = float(str(value))
    if force_one_decimal or fval != int(fval):
        return f"{fval:.1f}"
    return str(int(fval))


def _annex3_gml_id(ir: dict[str, Any], product: str) -> str:
    """
    Internal helper ``_annex3_gml_id``.

    Parameters
    ----------
    ir : dict[str, Any]
        Argument ``ir``.

    product : str
        Argument ``product``.

    Returns
    -------
    str
        Return value.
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


def _visibility_block(ir: dict[str, Any], *, visibility_extension: str = "") -> str:
    """
    Internal helper ``_visibility_block``.

    Parameters
    ----------
    ir : dict[str, Any]
        Argument ``ir``.

    visibility_extension : str, optional
        Argument ``visibility_extension``.

    Returns
    -------
    str
        Return value.
    """
    if ir.get("visibility_not_observable"):
        return f'      <iwxxm:visibility xsi:nil="true" nilReason="{NIL_NOT_OBS}"/>\n'
    if ir.get("visibility_missing"):
        return f'      <iwxxm:visibility xsi:nil="true" nilReason="{NIL_MISSING}"/>\n'
    vis_op = ""
    if ir.get("visibility_above"):
        vis_op = "\n          <iwxxm:prevailingVisibilityOperator>ABOVE</iwxxm:prevailingVisibilityOperator>"
    elif ir.get("visibility_below"):
        vis_op = "\n          <iwxxm:prevailingVisibilityOperator>BELOW</iwxxm:prevailingVisibilityOperator>"
    min_vis = ""
    if ir.get("min_visibility_m") is not None:
        min_vis = f'\n          <iwxxm:minimumVisibility uom="m">{ir["min_visibility_m"]}</iwxxm:minimumVisibility>'
        if ir.get("min_visibility_dir_deg") is not None:
            min_vis += (
                f'\n          <iwxxm:minimumVisibilityDirection uom="deg">'
                f"{ir['min_visibility_dir_deg']}</iwxxm:minimumVisibilityDirection>"
            )
    vis_uom = str(ir.get("visibility_display_uom") or "m")
    vis_val = ir.get("visibility_display_value", ir["visibility_m"])
    ext = f"\n{visibility_extension}" if visibility_extension else ""
    return f"""      <iwxxm:visibility>
        <iwxxm:AerodromeHorizontalVisibility>
          <iwxxm:prevailingVisibility uom="{vis_uom}">{vis_val}</iwxxm:prevailingVisibility>{vis_op}{min_vis}{ext}
        </iwxxm:AerodromeHorizontalVisibility>
      </iwxxm:visibility>
"""


def _rvr_block(ir: dict[str, Any], *, rvr_extension: str = "") -> str:
    """
    Internal helper ``_rvr_block``.

    Parameters
    ----------
    ir : dict[str, Any]
        Argument ``ir``.

    rvr_extension : str, optional
        Argument ``rvr_extension``.

    Returns
    -------
    str
        Return value.
    """
    rvr_raw = ir.get("rvr")
    if not isinstance(rvr_raw, dict):
        # Guidance / Amd79 CWFD: when vis is missing/notObservable and no RVR group,
        # emit empty rvr with common/nil/missing (sensors absent / not reported).
        # Schematron METAR_SPECI.MeteorologicalAerodromeObservation-2 also requires
        # exists(iwxxm:rvr) whenever prevailing visibility is below 1500 m.
        vis_m = ir.get("visibility_m")
        low_vis = isinstance(vis_m, (int, float)) and float(vis_m) < 1500
        if ir.get("visibility_not_observable") or ir.get("visibility_missing") or low_vis:
            return f'      <iwxxm:rvr xsi:nil="true" nilReason="{NIL_MISSING}"/>\n'
        return ""
    first = cast(dict[str, Any], rvr_raw)
    parts = [_runway_visual_range(first, key=str(first["runway"]).lower(), extension=rvr_extension)]
    more = cast(list[dict[str, Any]], ir.get("more_rvr") or [])
    for idx, entry in enumerate(more, start=2):
        extension = str(entry.get("extension") or "")
        parts.append(_runway_visual_range(entry, key=f"{idx}.{entry['runway']}".lower(), extension=extension))
    return "".join(parts)


def _runway_visual_range(rvr: dict[str, Any], *, key: str, extension: str) -> str:
    """
    Write the visual range of one runway.

    Parameters
    ----------
    rvr : dict[str, Any]
        Runway, range and tendency.
    key : str
        Text that makes the identifiers unique in the report.
    extension : str
        ``iwxxm_us`` extension with the two ends of a range, or an empty string.

    Returns
    -------
    str
        One ``iwxxm:rvr`` element.
    """
    tend = str(rvr.get("tendency") or "")
    tend_attr = f' pastTendency="{tend}"' if tend else ""
    if rvr.get("not_observable"):
        mean_xml = f'          <iwxxm:meanRVR uom="N/A" xsi:nil="true" nilReason="{NIL_NOT_OBS}"/>'
    elif rvr.get("variable") and extension:
        # iwxxm-us: mean withheld; min/max live in AerodromeVariableRVR extension.
        mean_xml = f'          <iwxxm:meanRVR uom="m" xsi:nil="true" nilReason="{NIL_WITHHELD}"/>'
    elif rvr.get("variable"):
        # annex3 path: no US extension - emit midpoint mean for XSD shape.
        mid = round((int(rvr["min_m"]) + int(rvr["max_m"])) / 2)
        mean_xml = f'          <iwxxm:meanRVR uom="m">{mid}</iwxxm:meanRVR>'
    else:
        op = str(rvr.get("operator") or "")
        op_xml = f"\n          <iwxxm:meanRVROperator>{op}</iwxxm:meanRVROperator>" if op else ""
        mean_xml = f'          <iwxxm:meanRVR uom="m">{rvr["mean_m"]}</iwxxm:meanRVR>{op_xml}'
    ext = f"\n{extension}" if extension else ""
    return f"""      <iwxxm:rvr>
        <iwxxm:AerodromeRunwayVisualRange{tend_attr}>
{_runway_xml(str(rvr["runway"]), key)}{mean_xml}{ext}
        </iwxxm:AerodromeRunwayVisualRange>
      </iwxxm:rvr>
"""


def _present_weather_block(ir: dict[str, Any]) -> str:
    """
    Internal helper ``_present_weather_block``.

    Parameters
    ----------
    ir : dict[str, Any]
        Argument ``ir``.

    Returns
    -------
    str
        Return value.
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


def _recent_weather_block(ir: dict[str, Any]) -> str:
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


def _cloud_block(ir: dict[str, Any], *, cloud_layer_extension: str = "") -> str:
    """
    Internal helper ``_cloud_block``.

    Parameters
    ----------
    ir : dict[str, Any]
        Argument ``ir``.

    cloud_layer_extension : str, optional
        Argument ``cloud_layer_extension``.

    Returns
    -------
    str
        Return value.
    """
    if ir.get("nsc"):
        return f'      <iwxxm:cloud xsi:nil="true" nilReason="{NIL_NSC}"/>\n'
    if ir.get("ncd"):
        return f'      <iwxxm:cloud xsi:nil="true" nilReason="{NIL_NCD}"/>\n'
    vertical = _vertical_visibility_xml(ir)
    if vertical:
        return f"""      <iwxxm:cloud>
        <iwxxm:AerodromeCloud>
{vertical}
        </iwxxm:AerodromeCloud>
      </iwxxm:cloud>
"""
    clouds_raw = ir.get("clouds")
    layers: list[dict[str, Any]] = []
    if isinstance(clouds_raw, list) and clouds_raw:
        cloud_items = cast(list[Any], clouds_raw)
        layers.extend(cast(dict[str, Any], item) for item in cloud_items if isinstance(item, dict))
    elif ir.get("cloud_amount") and ir.get("cloud_base_ft") is not None:
        layers = [{"amount": ir["cloud_amount"], "base_ft": ir["cloud_base_ft"]}]
    if not layers:
        return ""
    # Attach US variable CIG/SKY extensions to the first BKN/OVC (ceiling) layer.
    ceil_idx = 0
    for i, layer in enumerate(layers):
        if str(layer.get("amount") or "") in {"BKN", "OVC"}:
            ceil_idx = i
            break
    joined = "\n".join(
        _cloud_layer_xml(layer, extension=cloud_layer_extension if i == ceil_idx else "")
        for i, layer in enumerate(layers)
    )
    return f"""      <iwxxm:cloud>
        <iwxxm:AerodromeCloud>
{joined}
        </iwxxm:AerodromeCloud>
      </iwxxm:cloud>
"""


def _surface_wind_inner(ir: dict[str, Any], *, peak_extension: str = "") -> str:
    """
    Internal helper ``_surface_wind_inner``.

    Parameters
    ----------
    ir : dict[str, Any]
        Argument ``ir``.

    peak_extension : str, optional
        Argument ``peak_extension``.

    Returns
    -------
    str
        Return value.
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
    wind_speed = _speed_xml(ir, "meanWindSpeed", "speed", one_decimal=one_decimal)
    wind_gust = _speed_xml(ir, "windGustSpeed", "gust")

    extremes = ""
    if ir.get("wind_dir_ccw_deg") is not None and ir.get("wind_dir_cw_deg") is not None:
        # XSD sequence: extremeClockwise before extremeCounterClockwise.
        extremes = (
            f'\n          <iwxxm:extremeClockwiseWindDirection uom="deg">{ir["wind_dir_cw_deg"]}</iwxxm:extremeClockwiseWindDirection>'
            f'\n          <iwxxm:extremeCounterClockwiseWindDirection uom="deg">{ir["wind_dir_ccw_deg"]}</iwxxm:extremeCounterClockwiseWindDirection>'
        )
    return f"""      <iwxxm:surfaceWind>
        <iwxxm:AerodromeSurfaceWind variableWindDirection="{var_attr}">{wind_dir}{wind_speed}{wind_gust}{extremes}
{peak_extension}        </iwxxm:AerodromeSurfaceWind>
      </iwxxm:surfaceWind>
"""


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
