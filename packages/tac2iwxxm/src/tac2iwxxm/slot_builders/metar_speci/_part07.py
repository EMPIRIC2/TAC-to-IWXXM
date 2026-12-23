"""Split part body (exec'd into package namespace): the groups of the observation."""

from __future__ import annotations


def _read_wind(reader: TacReader, target: dict[str, Any]) -> bool:
    """
    Read the surface wind.

    Parameters
    ----------
    reader : TacReader
        Text of the observation or of one trend.
    target : dict[str, Any]
        Observation or trend that receives the wind.

    Returns
    -------
    bool
        Whether there is a wind group.
    """
    wind = reader.take(_WIND)
    if wind is None:
        return False
    direction, speed, gust = wind.group("dir"), wind.group("spd"), wind.group("gust")
    if direction == "///" and speed == "//":
        target["wind_not_observable"] = True
        return True
    target["wind_variable"] = direction == "VRB"
    target["wind_dir_deg"] = int(direction) if direction.isdigit() else None
    target["wind_dir_not_observable"] = direction == "///"
    metres_per_second = wind.group("uom") == "MPS"
    for name, value, above in (("speed", speed, "above"), ("gust", gust, "gust_above")):
        if value is None:
            continue
        if value == "//":
            target["wind_speed_not_observable"] = True
            continue
        target[f"wind_{name}_kt"] = round(int(value) * 1.94384) if metres_per_second else int(value)
        if metres_per_second:
            target[f"wind_{name}_mps"] = int(value)
        if wind.group(above):
            target[f"wind_{name}_above"] = True
    return True


def _assign_metres(target: dict[str, Any], measured: tuple[int, bool]) -> bool:
    """
    Store the prevailing visibility in metres.

    Parameters
    ----------
    target : dict[str, Any]
        Observation or trend that receives the visibility.
    measured : tuple[int, bool]
        Metres, and whether the visibility is that or more.

    Returns
    -------
    bool
        Always true, because a visibility was stored.
    """
    target["visibility_m"], target["visibility_above"] = measured
    return True


def _read_prevailing_visibility(reader: TacReader, target: dict[str, Any]) -> bool:
    """
    Read the prevailing visibility in statute miles, kilometres or metres.

    Parameters
    ----------
    reader : TacReader
        Text of the observation or of one trend.
    target : dict[str, Any]
        Observation or trend that receives the visibility.

    Returns
    -------
    bool
        Whether there is such a group.
    """
    miles = reader.take(_VIS_SM)
    if miles is not None:
        sm = _parse_sm_fraction(miles.group("vis"))
        whole = int(sm)
        target["visibility_sm"] = whole if sm == whole else sm
        metres, above = prevailing_from_statute_miles(sm)
        if miles.group("mod") == "M":
            target["visibility_below"] = True
        return _assign_metres(target, (metres, above or miles.group("mod") == "P"))
    kilometres = reader.take(_VIS_KM)
    if kilometres is not None:
        target["visibility_km"] = int(kilometres.group("vis"))
        return _assign_metres(target, prevailing_from_kilometres(target["visibility_km"]))
    metres_group = reader.take(_VIS_M)
    if metres_group is None:
        return False
    return _assign_metres(target, prevailing_from_metre_group(int(metres_group.group("vis"))))


def _read_visibility(reader: TacReader, ir: dict[str, Any], *, trends: str) -> None:
    """
    Read the prevailing and the minimum visibility of the observation.

    Parameters
    ----------
    reader : TacReader
        Text of the observation.
    ir : dict[str, Any]
        Observation that receives the visibility.
    trends : str
        Text of the trends. ``////`` can be there and not in the observation (#1562).
    """
    if reader.take(_VIS_NOT_OBS) is not None:
        ir["visibility_not_observable"] = True
        return
    found = _read_prevailing_visibility(reader, ir)
    minimum = reader.take(_VIS_MIN)
    if minimum is not None:
        ir["min_visibility_m"] = int(minimum.group("vis"))
        ir["min_visibility_dir_deg"] = _COMPASS_DEG[minimum.group("dir")]
        if not found:
            # ``2000E`` alone is the visibility too.
            found = _assign_metres(ir, prevailing_from_metre_group(ir["min_visibility_m"]))
    if not found:
        key = "visibility_not_observable" if _VIS_NOT_OBS.search(trends) else "visibility_missing"
        ir[key] = True


def _cloud_layer(group: re.Match[str]) -> dict[str, Any]:
    """
    Return one cloud layer.

    Parameters
    ----------
    group : re.Match[str]
        A match of ``_CLOUD``.

    Returns
    -------
    dict[str, Any]
        Amount, base and type. A solidus group gives a ``..._not_observable`` flag.
    """
    layer: dict[str, Any] = {}
    amount, base, kind = group.group("amt"), group.group("base"), group.group("ctype")
    if amount == "///":
        layer["amount_not_observable"] = True
    else:
        layer["amount"] = amount
    if base == "///":
        layer["base_not_observable"] = True
    else:
        layer["base_ft"] = int(base) * 100
    if kind == "///":
        layer["cloud_type_not_observable"] = True
    elif kind:
        layer["cloud_type"] = kind
    return layer


def _read_cloud_layers(reader: TacReader) -> list[dict[str, Any]]:
    """
    Read the cloud layers. The schema holds four, so any more stay unread.

    Parameters
    ----------
    reader : TacReader
        Text of the observation or of one trend.

    Returns
    -------
    list[dict[str, Any]]
        Cloud layers in text order.
    """
    layers: list[dict[str, Any]] = []
    while len(layers) < _MAX_CLOUD_LAYERS and (group := reader.take(_CLOUD)) is not None:
        layers.append(_cloud_layer(group))
    return layers


def _read_sky(reader: TacReader) -> dict[str, Any]:
    """
    Read the one sky state that the schema can hold: ``NSC``, ``NCD``, ``VV``, clear sky or layers.

    Parameters
    ----------
    reader : TacReader
        Text of the observation or of one trend.

    Returns
    -------
    dict[str, Any]
        Cloud fields, or an empty mapping.
    """
    if reader.take(_NSC) is not None:
        return {"nsc": True}
    if reader.take(_NCD) is not None:
        return {"ncd": True}
    vertical = reader.take(_VV)
    if vertical is not None:
        if vertical.group("vv") == "///":
            return {"vertical_visibility_not_observable": True}
        return {"vertical_visibility_ft": int(vertical.group("vv")) * 100}
    if reader.take(_SKC_CLR) is not None:
        # The WMO list of amounts has SKC and not CLR.
        return {"clouds": [{"amount": "SKC", "base_inapplicable": True}]}
    layers = _read_cloud_layers(reader)
    return {"clouds": layers} if layers else {}


def _note_cloud_details(ir: dict[str, Any]) -> None:
    """
    Add the cloud fields that the soft preview and older callers use.

    Parameters
    ----------
    ir : dict[str, Any]
        Observation with its ``clouds``.
    """
    layers = ir.setdefault("clouds", [])
    if any(layer.get("base_not_observable") for layer in layers):
        ir["cloud_height_incomplete"] = True
    if any(layer.get("amount_not_observable") for layer in layers):
        ir["cloud_amount_not_observable"] = True
    if layers and "amount" in layers[0]:
        ir["cloud_amount"] = layers[0]["amount"]
    if layers and "base_ft" in layers[0]:
        ir["cloud_base_ft"] = layers[0]["base_ft"]


def _read_weather(reader: TacReader) -> list[str]:
    """
    Read the weather codes. The schema holds three, so any more stay unread.

    Parameters
    ----------
    reader : TacReader
        Text of the observation or of one trend.

    Returns
    -------
    list[str]
        Codes of the WMO list in text order.
    """
    found = [match for match in _WX_TOKEN.finditer(reader.text) if match.group("wx") in PRESENT_WEATHER_CODES]
    for match in found[:_MAX_WEATHER_CODES]:
        reader.mark(*match.span())
    return [match.group("wx") for match in found[:_MAX_WEATHER_CODES]]


def _read_recent_weather(reader: TacReader, ir: dict[str, Any]) -> None:
    """
    Read the recent weather. The schema holds three codes, so any more stay unread.

    Parameters
    ----------
    reader : TacReader
        Text of the observation.
    ir : dict[str, Any]
        Observation that receives the codes.
    """
    found = [match for match in _RECENT_BODY.finditer(reader.text) if accept_recent_code(match.group("wx"))]
    codes = [match.group("wx") for match in found[:_MAX_WEATHER_CODES]]
    for match in found[:_MAX_WEATHER_CODES]:
        reader.mark(*match.span())
    if codes:
        ir["recent_weather"] = codes


def _read_temperatures(reader: TacReader, ir: dict[str, Any]) -> None:
    """
    Read the air temperature and the dewpoint. One of them can be missing.

    Parameters
    ----------
    reader : TacReader
        Text of the observation.
    ir : dict[str, Any]
        Observation that receives the temperatures.
    """
    group = reader.take(_TEMPERATURE)
    if group is None:
        ir["temp_missing"] = ir["dewpoint_missing"] = True
        return
    air = group.group("temp") or "//"
    for name, token in (("temp", air), ("dewpoint", group.group("dew") or group.group("dew_only"))):
        if token is None:
            ir[f"{name}_missing"] = True
        elif token == "//":
            ir[f"{name}_not_observable"] = True
        else:
            ir[f"{name}_c"] = _celsius(token)


def _read_pressure(reader: TacReader, ir: dict[str, Any], *, remarks: str) -> None:
    """
    Read the QNH.

    Parameters
    ----------
    reader : TacReader
        Text of the observation.
    ir : dict[str, Any]
        Observation that receives the pressure.
    remarks : str
        Text of the remarks. Some stations report ``A`` before them and ``Q`` in them (#1412).
    """
    if reader.take(_QNH_NOT_OBS) is not None:
        ir["qnh_not_observable"] = True
        return
    qnh = reader.take(_QNH_HPA) or _QNH_HPA.search(remarks)
    if qnh is not None:
        # #1412: a reported Q group is already hectopascals, so an A group with it stays unread.
        ir["qnh_hpa"] = float(qnh.group("qnh"))
        inches = _ALT_INHG.search(reader.text)
    else:
        inches = reader.take(_ALT_INHG)
        if inches is None:
            ir["qnh_missing"] = True
            return
        ir["qnh_hpa"] = _inhg_to_hpa(inches.group("alt"))
    if inches is not None:
        ir["altimeter_inhg"] = int(inches.group("alt")) / 100.0


def _rvr_entry(group: re.Match[str]) -> dict[str, Any]:
    """
    Return the visual range of one runway.

    Parameters
    ----------
    group : re.Match[str]
        A match of ``_RVR``.

    Returns
    -------
    dict[str, Any]
        Runway, range in metres and tendency.
    """
    if group.group("val") is None:
        return {"runway": group.group("rwy"), "not_observable": True}
    # US / CA FT → metres; ICAO metre groups stay as-is.
    metre = 0.3048 if group.group("ft") or group.group("ft_ca") else 1
    low = round(int(group.group("val")) * metre)
    entry: dict[str, Any] = {
        "runway": group.group("rwy"),
        "tendency": {"U": "UPWARD", "D": "DOWNWARD", "N": "NO_CHANGE"}.get(
            group.group("tend") or group.group("tend_ca") or ""
        ),
    }
    if group.group("max") is None:
        operator = {"P": "ABOVE", "M": "BELOW"}.get(group.group("op") or "")
        return {**entry, "mean_m": low, "operator": operator}
    return {
        **entry,
        "variable": True,
        "min_m": low,
        "max_m": round(int(group.group("max")) * metre),
        "below_sensor_minimum": group.group("op") == "M",
        "above_sensor_maximum": group.group("max_op") == "P",
    }


def _read_rvr(reader: TacReader, ir: dict[str, Any]) -> None:
    """
    Read the visual range of every runway.

    Parameters
    ----------
    reader : TacReader
        Text of the observation.
    ir : dict[str, Any]
        Observation. The first runway is in ``rvr`` and the others are in ``more_rvr``.
    """
    groups = reader.take_all(_RVR)
    if not groups:
        return
    first, *others = [_rvr_entry(group) for group in groups]
    ir["rvr"] = first
    if others:
        ir["more_rvr"] = others
    # The base schema has only a mean, so the two ends of a range are in the US extension alone.
    ranges = [group.group() for group in groups if group.group("max")]
    if ranges:
        ir["us_only_text"] = ranges


def _read_wind_shear(reader: TacReader, ir: dict[str, Any]) -> None:
    """
    Read the runways with wind shear.

    Parameters
    ----------
    reader : TacReader
        Text of the observation.
    ir : dict[str, Any]
        Observation. ``ALL`` stands for all runways.
    """
    groups = reader.take_all(_WIND_SHEAR)
    if groups:
        everywhere = any(group.group("all") for group in groups)
        ir["wind_shear_runways"] = ["ALL"] if everywhere else [group.group("rwy") for group in groups]


def _read_sea(reader: TacReader, ir: dict[str, Any]) -> None:
    """
    Read the sea temperature with the state of the sea or the wave height.

    Parameters
    ----------
    reader : TacReader
        Text of the observation.
    ir : dict[str, Any]
        Observation. A value of ``None`` was not observed.
    """
    group = reader.take(_SEA)
    if group is None:
        return
    sea: dict[str, Any] = {"temp_c": None if group.group("temp") == "//" else _celsius(group.group("temp"))}
    if group.group("state"):
        sea["state"] = None if group.group("state") == "/" else group.group("state")
    else:
        sea["wave_height_m"] = None if group.group("height") == "///" else int(group.group("height")) / 10.0
    ir["sea"] = sea
