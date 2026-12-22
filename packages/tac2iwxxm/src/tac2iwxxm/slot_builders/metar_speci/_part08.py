"""Split part body (exec'd into package namespace): the trends and the whole observation."""

from __future__ import annotations


def _observation_stamp(ir: dict[str, Any], *, hhmm: str | None = None) -> str:
    """
    Return the time of the observation, or the time of a trend.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed header.
    hhmm : str | None, optional
        Hour and minute of a trend. A time before the observation is on the next day.

    Returns
    -------
    str
        UTC timestamp.
    """
    from tac2iwxxm.time_anchor import iso_stamp

    # Match annex3 emit stamp month/year for YUDO WMO examples.
    legacy = "2012-08" if str(ir.get("station")) == "YUDO" else "2023-06"
    observed = f"{int(ir['hour']):02d}{int(ir['minute']):02d}"
    time = hhmm or observed
    stamp = iso_stamp(ir, int(ir["day"]), int(time[:2]), int(time[2:]), legacy=legacy)
    if time >= observed:
        return stamp
    next_day = date.fromisoformat(f"{stamp[:7]}-01") + timedelta(days=int(ir["day"]))
    return f"{next_day.isoformat()}{stamp[10:]}"


def _read_trend_time(ir: dict[str, Any], reader: TacReader, trend: dict[str, Any]) -> None:
    """
    Read ``FM``, ``TL`` or ``AT``. ``FM`` and ``TL`` together give a period.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed header.
    reader : TacReader
        Text of one trend.
    trend : dict[str, Any]
        Trend that receives the time.
    """
    times: dict[str, str] = {}
    for match in _TREND_TIME.finditer(reader.text):
        if match.group("which") not in times:
            times[match.group("which")] = _observation_stamp(ir, hhmm=match.group("hhmm"))
            reader.mark(*match.span())
    if "TL" in times:
        trend["time_indicator"] = "FROM_UNTIL" if "FM" in times else "UNTIL"
        trend["phenomenon_begin"] = times.get("FM") or _observation_stamp(ir)
        trend["phenomenon_end"] = times["TL"]
    elif times:
        trend["time_indicator"] = "AT" if "AT" in times else "FROM"
        trend["phenomenon_at"] = times.get("AT") or times["FM"]


def _parse_trend_group(ir: dict[str, Any], kind: str, body: str | TacReader) -> dict[str, Any]:
    """
    Read one trend.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed header.
    kind : str
        ``BECMG``, ``TEMPO`` or ``NOSIG``.
    body : str | TacReader
        Text after ``kind``.

    Returns
    -------
    dict[str, Any]
        Trend fields.
    """
    if kind == "NOSIG":
        return {"change_indicator": "NOSIG", "nil_nosig": True}
    reader = TacReader(body) if isinstance(body, str) else body
    trend: dict[str, Any] = {"change_indicator": "BECOMING" if kind == "BECMG" else "TEMPORARY_FLUCTUATIONS"}
    _read_trend_time(ir, reader, trend)
    wind = _WIND.search(reader.text)
    if wind is not None and wind.group("dir").isdigit() and wind.group("spd").isdigit():
        # The schema of a trend has no variable direction and no nil, so such a wind stays unread.
        _read_wind(reader, trend)
    if reader.take(_CAVOK) is not None:
        trend["cavok"] = True
        return trend
    _read_prevailing_visibility(reader, trend)
    weather = _read_weather(reader)
    if weather:
        trend["weather"] = weather
    elif reader.take(_NSW) is not None:
        trend["weather_nsw"] = True
    sky = _read_sky(reader)
    trend["cloud_nsc"] = sky.pop("nsc", False)
    trend.update(sky)
    return trend


def _tempo_summary(trends: list[dict[str, Any]]) -> dict[str, Any] | None:
    """
    Return the first ``TEMPO`` in the short form that older callers use.

    Parameters
    ----------
    trends : list[dict[str, Any]]
        Trends in text order.

    Returns
    -------
    dict[str, Any] | None
        Visibility and ``NSW`` of the first ``TEMPO``, or ``None``.
    """
    for trend in trends:
        if trend["change_indicator"] == "TEMPORARY_FLUCTUATIONS":
            kept = {key: trend[key] for key in ("visibility_m", "weather_nsw") if trend.get(key) is not None}
            return {"change_indicator": "TEMPORARY_FLUCTUATIONS", **kept}
    return None


def _parse_trends(ir: dict[str, Any], text: str) -> None:
    """
    Read every trend of the report.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed report that receives the trends.
    text : str
        Text from the first trend.
    """
    trends: list[dict[str, Any]] = []
    for group in _TREND_GROUP.finditer(text):
        kind = group.group("kind")
        if kind.startswith(("INTER", "PROB")):
            _note_unread(ir, group.group())
            continue
        if kind == "NOISG":
            ir["nosig_typo_alias"] = True
            kind = "NOSIG"
        reader = TacReader(group.group("body"))
        trends.append(_parse_trend_group(ir, kind, reader))
        _note_unread(ir, reader)
    if not trends:
        return
    ir["trend_forecasts"] = trends
    tempo = _tempo_summary(trends)
    if tempo is not None:
        ir["tempo_trend"] = tempo
    if any(trend.get("nil_nosig") for trend in trends):
        ir["nosig"] = True


def _note_unread(ir: dict[str, Any], text: str | TacReader) -> None:
    """
    Keep text that is not in the IWXXM, for the warning that quotes it.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed report that receives ``unread_lines``.
    text : str | TacReader
        Text of which nothing was read, or a reader that knows what was read.
    """
    reader = TacReader(text) if isinstance(text, str) else text
    lines = [{"label": "", "text": run} for run in reader.unread() if run]
    if lines:
        ir.setdefault("unread_lines", []).extend(lines)


def _parse_observation(ir: dict[str, Any], reader: TacReader, *, trends: str, remarks: str) -> None:
    """
    Read the observation, which is the text before the trends and the remarks.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed header that receives the observation.
    reader : TacReader
        Text of the observation.
    trends : str
        Text of the trends.
    remarks : str
        Text of the remarks.
    """
    if not _read_wind(reader, ir):
        ir["wind_missing"] = True
    elif "wind_not_observable" not in ir:
        sector = reader.take(_WIND_SECTOR)
        if sector is not None:
            ir["wind_dir_ccw_deg"] = int(sector.group("ccw"))
            ir["wind_dir_cw_deg"] = int(sector.group("cw"))
    if ir.get("ca_minimal_observation"):
        _read_temperatures(reader, ir)
        _read_pressure(reader, ir, remarks=remarks)
        return
    if reader.take(_CAVOK) is not None:
        ir["cavok"] = True
        _assign_metres(ir, (10000, True))
    else:
        _read_visibility(reader, ir, trends=trends)
        _read_rvr(reader, ir)
        ir.update(_read_sky(reader))
        weather = _read_weather(reader)
        if weather:
            ir["present_weather"] = weather
        elif reader.take(_WEATHER_NOT_OBS) is not None:
            ir["present_weather_not_observable"] = True
    _note_cloud_details(ir)
    _read_temperatures(reader, ir)
    _read_pressure(reader, ir, remarks=remarks)
    _read_recent_weather(reader, ir)
    _read_wind_shear(reader, ir)
    _read_sea(reader, ir)
