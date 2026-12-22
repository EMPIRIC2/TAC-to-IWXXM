"""Split part body (exec'd into package namespace)."""

from __future__ import annotations


def _change_header(chunk: str) -> tuple[dict[str, Any], re.Match[str]] | None:
    """
    Read the indicator of a change group, with its period and its conditions.

    Parameters
    ----------
    chunk : str
        One change group.

    Returns
    -------
    tuple[dict[str, Any], re.Match[str]] | None
        Indicator fields and the match with ``from``, ``to`` and ``body``, or ``None``.
    """
    match = _CHANGE_HEADER.match(chunk)
    if match is None or not (match.group("pct") or match.group("kind")):
        return None
    percent, kind = match.group("pct"), match.group("kind")
    fields: dict[str, Any] = {"change_indicator": "BECOMING" if kind == "BECMG" else "TEMPORARY_FLUCTUATIONS"}
    if percent:
        fields["change_indicator"] = f"PROBABILITY_{percent}" + ("_TEMPORARY_FLUCTUATIONS" if kind else "")
    if kind in {"EMPO", "INTER"}:
        # IWXXM has no INTER (BoM, under 30 minutes), so the word is kept for diagnostics.
        fields["tac_change_indicator"] = kind
    return fields, match


def _parse_from_group(ir: dict[str, Any], match: re.Match[str]) -> dict[str, Any]:
    """
    Read the start of an ``FM`` group, which lasts until the end of validity.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed TAF header.
    match : re.Match[str]
        Match of the group.

    Returns
    -------
    dict[str, Any]
        Indicator and period.
    """
    stamp = match.group("stamp")
    return {
        "change_indicator": "FROM",
        "phenomenon_begin": _taf_day_hour_stamp(ir, stamp[:4], minute=int(stamp[4:])),
        "phenomenon_end": _taf_valid_end_stamp(ir),
    }


def _parse_change_group(ir: dict[str, Any], chunk: str) -> dict[str, Any] | None:
    """
    Read one change group.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed TAF header. Text with no place in the IWXXM is added to ``unread_lines``.
    chunk : str
        One change group.

    Returns
    -------
    dict[str, Any] | None
        Change forecast, or ``None`` when the text is not a change group.
    """
    match = _FM.match(chunk)
    if match is not None:
        change = _parse_from_group(ir, match)
    else:
        header = _change_header(chunk)
        if header is None:
            _note_unread(ir, chunk)
            return None
        change, match = header
        begin, end = match.group("from"), match.group("to")
        if begin is None and not match.group("body").strip() and match.group("kind") is None:
            # ``PROB40 FM...``: the probability belongs to no period that IWXXM can hold.
            _note_unread(ir, chunk)
            return None
        change["phenomenon_begin"] = _taf_day_hour_stamp(ir, begin) if begin else _taf_valid_begin_stamp(ir)
        change["phenomenon_end"] = _taf_day_hour_stamp(ir, end) if end else _taf_valid_end_stamp(ir)
        if begin is None:
            change["period_missing"] = True
    reader = TacReader(match.group("body"))
    if not reader.text.strip():
        change["conditions_missing"] = True
    change.update(_parse_forecast_body(reader))
    _note_unread(ir, reader)
    return change


def _parse_change_groups(ir: dict[str, Any], body: str) -> list[dict[str, Any]]:
    """
    Read every change group of a TAF.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed TAF header.
    body : str
        Text from the first change group.

    Returns
    -------
    list[dict[str, Any]]
        Change forecasts in text order.
    """
    changes = [_parse_change_group(ir, raw.strip()) for raw in _CHANGE_GROUP.findall(body)]
    return [change for change in changes if change is not None]


def _split_first_report(body: str) -> tuple[str, str, str]:
    """
    Split the forecast from its remarks and from a report that follows it.

    Parameters
    ----------
    body : str
        Text after the TAF header.

    Returns
    -------
    tuple[str, str, str]
        Forecast, remarks, and the text after the end of the report.
    """
    end = _REPORT_END.search(body)
    report, rest = (body, "") if end is None else (body[: end.start()], body[end.start() :])
    remarks = _REMARKS.search(report)
    if remarks is None:
        return report, "", re.sub(r"\bNNNN\b", "", rest)
    return report[: remarks.start()], report[remarks.start() :], re.sub(r"\bNNNN\b", "", rest)


def _parse_base_forecast(ir: dict[str, Any], text: str) -> None:
    """
    Read the base forecast, with the groups that one national profile can write.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed TAF that receives the fields.
    text : str
        Text before the first change group.
    """
    reader = TacReader(text)
    # A shear group holds a wind, so read it before the surface wind.
    shear = reader.take(_NCLWS)
    if shear is not None:
        ir["nclws"] = {
            "layer_top_ft": int(shear.group("height")) * 100,
            "wind_dir_deg": int(shear.group("dir")),
            "wind_speed_kt": int(shear.group("spd")),
        }
        ir.setdefault("ca_only_text", []).append(shear.group())
    crystals = reader.take(_ICE_CRYSTALS)
    if crystals is not None:
        href = resolve_national_href(area="forecast_weather", token="IC")
        ir["ca_forecast_weather_hrefs"] = [href or f"{_CODE_CA_PRESENT_FORECAST_WEATHER}/IC"]
        ir.setdefault("ca_only_text", []).append(crystals.group())
    altimeter = reader.take(_ALT_INHG)
    if altimeter is not None:
        # US TAF forecast lowest altimeter (hundredths inHg).
        ir["forecast_altimeter_inhg"] = int(altimeter.group("alt")) / 100.0
        ir.setdefault("us_only_text", []).append(altimeter.group())
    ir.update(_parse_forecast_body(reader))
    _note_unread(ir, reader)


def _parse_empty_report(ir: dict[str, Any], report: str, *, has_period: bool) -> bool:
    """
    Read a TAF that is only ``NIL`` or ``CNL``.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed TAF header that receives the flag.
    report : str
        Forecast text.
    has_period : bool
        Whether the header gives a period. Without one the TAF can only be ``NIL``.

    Returns
    -------
    bool
        Whether the report holds no forecast.
    """
    for key, pattern in (("nil", _NIL), ("cancel", _CNL)):
        reader = TacReader(report)
        found = pattern.match(report.lstrip()) if has_period else _NIL.search(report)
        ir[key] = found is not None
        if found is not None:
            reader.take(pattern)
            _note_unread(ir, reader)
            return True
    return False
