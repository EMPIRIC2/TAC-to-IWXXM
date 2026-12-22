"""Split part body (exec'd into package namespace)."""

from __future__ import annotations


def _modifier_flags(joined: str) -> dict[str, bool]:
    """
    Internal helper ``_modifier_flags``.

    Parameters
    ----------
    joined : str
        Argument ``joined``.

    Returns
    -------
    dict[str, bool]
        Return value.
    """
    upper = joined.upper()
    # "TAF AMD …" / "TAF COR …" (not station-embedded).
    return {
        "amendment": bool(re.search(r"\bTAF\s+AMD\b", upper)),
        "correction": bool(re.search(r"\bTAF\s+COR\b", upper)),
    }


def _parse_clouds(reader: TacReader) -> list[dict[str, Any]]:
    """
    Read the cloud layers. The schema holds four, so any more stay unread.

    Parameters
    ----------
    reader : TacReader
        Text of one forecast.

    Returns
    -------
    list[dict[str, Any]]
        Cloud layers.
    """
    layers: list[dict[str, Any]] = []
    while len(layers) < _MAX_CLOUD_LAYERS and (found := reader.take(_CLOUD)) is not None:
        layer: dict[str, Any] = {"amount": found.group("amt")}
        base = found.group("base")
        if base == "///":
            layer["base_not_observable"] = True
        else:
            layer["base_ft"] = int(base) * 100
        if found.group("ctype"):
            layer["cloud_type"] = found.group("ctype")
        layers.append(layer)
    return layers


def _parse_wind(reader: TacReader, target: dict[str, Any]) -> None:
    """
    Read the surface wind.

    Parameters
    ----------
    reader : TacReader
        Text of one forecast.
    target : dict[str, Any]
        Forecast that receives the wind.
    """
    wind = reader.take(_WIND)
    if wind is None:
        return
    target["wind_variable"] = wind.group("dir") == "VRB"
    if not target["wind_variable"]:
        target["wind_dir_deg"] = int(wind.group("dir"))
    unit, number = ("mps", float) if wind.group("uom") == "MPS" else ("kt", int)
    target[f"wind_speed_{unit}"] = number(wind.group("spd"))
    target["wind_speed_above"] = wind.group("above") is not None
    if wind.group("gust"):
        target[f"wind_gust_{unit}"] = number(wind.group("gust"))
        target["wind_gust_above"] = wind.group("gust_above") is not None


def _parse_wx(reader: TacReader) -> list[str]:
    """
    Read the weather codes. The schema holds three, so any more stay unread.

    Parameters
    ----------
    reader : TacReader
        Text of one forecast.

    Returns
    -------
    list[str]
        Codes of the WMO list, or ``NSW`` alone.
    """
    found = [match for match in _WX_TOKEN.finditer(reader.text) if match.group("wx") in PRESENT_WEATHER_CODES]
    if not found:
        return ["NSW"] if reader.take(_NSW) is not None else []
    for match in found[:_MAX_WEATHER_CODES]:
        reader.mark(*match.span())
    return [match.group("wx") for match in found[:_MAX_WEATHER_CODES]]


def _parse_visibility(reader: TacReader) -> dict[str, Any]:
    """
    Read the prevailing visibility in statute miles, kilometres or metres.

    Parameters
    ----------
    reader : TacReader
        Text of one forecast.

    Returns
    -------
    dict[str, Any]
        Visibility fields, or an empty mapping.
    """
    vis_sm = reader.take(_VIS_SM)
    if vis_sm is not None:
        sm = parse_statute_mile_fraction(vis_sm.group("vis"))
        whole = int(sm)
        out: dict[str, Any] = {"visibility_sm": whole if sm == whole else sm}
        if vis_sm.group("mod") == "P":
            return {**out, "visibility_above": True}
        metres, above = prevailing_from_statute_miles(sm)
        out["visibility_above"] = above
        if above or sm != whole:
            out["visibility_m"] = metres
        return out
    vis_km = reader.take(_VIS_KM)
    if vis_km is not None:
        km = int(vis_km.group("vis"))
        return {
            "visibility_km": km,
            "visibility_m": km * 1000,
            "visibility_above": km >= 10,
            "visibility_display_uom": "[km_i]",
            "visibility_display_value": km,
        }
    vis = reader.take(_VIS_M)
    if vis is None:
        return {}
    metres, above = prevailing_from_metre_group(int(vis.group("vis")))
    return {"visibility_m": metres, "visibility_above": above}


def _parse_sky(reader: TacReader) -> dict[str, Any]:
    """
    Read the one sky state that the schema can hold: ``NSC``, ``NCD``, ``VV``, clear sky or layers.

    Parameters
    ----------
    reader : TacReader
        Text of one forecast.

    Returns
    -------
    dict[str, Any]
        Cloud fields, or an empty mapping.
    """
    if reader.take(_NSC) is not None:
        return {"nsc": True}
    if reader.take(_NCD) is not None:
        return {"ncd": True}
    vv = reader.take(_VV)
    if vv is not None:
        token = vv.group("vv")
        if token == "///":
            return {"vertical_visibility_not_observable": True}
        return {"vertical_visibility_ft": int(token) * 100}
    if reader.take(_SKC_CLR) is not None:
        # CLR maps to CloudAmountReportedAtAerodrome/SKC (no CLR concept URI).
        return {"clouds": [{"amount": "SKC", "base_inapplicable": True}], "cloud_amount": "SKC"}
    clouds = _parse_clouds(reader)
    if not clouds:
        return {}
    out: dict[str, Any] = {"clouds": clouds, "cloud_amount": clouds[0]["amount"]}
    if "base_ft" in clouds[0]:
        out["cloud_base_ft"] = clouds[0]["base_ft"]
    return out


def _parse_forecast_body(reader: TacReader) -> dict[str, Any]:
    """
    Read the conditions of a base forecast or of a change group.

    Parameters
    ----------
    reader : TacReader
        Text of one forecast. What stays unread has no place in the IWXXM.

    Returns
    -------
    dict[str, Any]
        Forecast fields.
    """
    out: dict[str, Any] = {}
    # TAF-7 asks for surfaceWind in the base forecast even when CAVOK is true.
    _parse_wind(reader, out)
    if reader.take(_CAVOK) is not None:
        out["cavok"] = True
        return out
    out.update(_parse_visibility(reader))
    out.update(_parse_sky(reader))
    weather = _parse_wx(reader)
    if weather:
        out["weather"] = weather
    return out


def _parse_temperatures(ir: dict[str, Any], reader: TacReader) -> list[dict[str, Any]]:
    """
    Read the ``TX`` and ``TN`` groups, which the schema holds as at most two pairs.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed TAF header.
    reader : TacReader
        Text of the whole forecast, because the groups can follow the last change group.

    Returns
    -------
    list[dict[str, Any]]
        Pairs of maximum and minimum. A maximum with no minimum stays unread.
    """
    highs = list(_TX.finditer(reader.text))
    lows = list(_TN.finditer(reader.text))
    pairs: list[dict[str, Any]] = []
    if highs and lows:
        # The WMO guidance repeats the single value when the numbers of groups differ.
        count = min(max(len(highs), len(lows)), _MAX_TEMPERATURE_PAIRS)
        chosen = [(highs[min(n, len(highs) - 1)], lows[min(n, len(lows) - 1)]) for n in range(count)]
        for high, low in chosen:
            pairs.append(
                {
                    "max_c": int(high.group("value").replace("M", "-")),
                    "max_time": _taf_day_hour_stamp(ir, high.group("ddhh")),
                    "min_c": int(low.group("value").replace("M", "-")),
                    "min_time": _taf_day_hour_stamp(ir, low.group("ddhh")),
                }
            )
            reader.mark(*high.span())
            reader.mark(*low.span())
    return pairs


def _note_unread(ir: dict[str, Any], text: str | TacReader) -> None:
    """
    Keep text that is not in the IWXXM, for the warning that quotes it.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed TAF that receives ``unread_lines``.
    text : str | TacReader
        Text of which nothing was read, or a reader that knows what was read.
    """
    reader = TacReader(text) if isinstance(text, str) else text
    lines = [{"label": "", "text": run} for run in reader.unread() if run]
    if lines:
        ir.setdefault("unread_lines", []).extend(lines)


def _taf_day_hour_stamp(ir: dict[str, Any], ddhh: str, *, minute: int = 0) -> str:
    """
    Internal helper ``_taf_day_hour_stamp``.

    Parameters
    ----------
    ir : dict[str, Any]
        Argument ``ir``.

    ddhh : str
        Argument ``ddhh``.

    minute : int, optional
        Argument ``minute``.

    Returns
    -------
    str
        Return value.
    """
    legacy = "2012-08" if ir.get("station") == "YUDO" else "2023-06"
    day = int(ddhh[0:2])
    hour = int(ddhh[2:4])
    # In a TAF that runs into the next month, a smaller day is in that month.
    start = int(ir["valid_from_day"])
    after_day = start if day < start and int(ir["valid_to_day"]) < start else None
    return iso_stamp(ir, day, hour, minute, legacy=legacy, after_day=after_day)


def _taf_valid_end_stamp(ir: dict[str, Any]) -> str:
    """
    Internal helper ``_taf_valid_end_stamp``.

    Parameters
    ----------
    ir : dict[str, Any]
        Argument ``ir``.

    Returns
    -------
    str
        Return value.
    """
    legacy = "2012-08" if ir.get("station") == "YUDO" else "2023-06"
    return iso_stamp(
        ir,
        int(ir["valid_to_day"]),
        int(ir["valid_to_hour"]),
        0,
        legacy=legacy,
        after_day=int(ir["valid_from_day"]),
    )


def _taf_valid_begin_stamp(ir: dict[str, Any]) -> str:
    """
    Internal helper ``_taf_valid_begin_stamp``.

    Parameters
    ----------
    ir : dict[str, Any]
        Argument ``ir``.

    Returns
    -------
    str
        Return value.
    """
    legacy = "2012-08" if ir.get("station") == "YUDO" else "2023-06"
    return iso_stamp(
        ir,
        int(ir["valid_from_day"]),
        int(ir["valid_from_hour"]),
        0,
        legacy=legacy,
    )
