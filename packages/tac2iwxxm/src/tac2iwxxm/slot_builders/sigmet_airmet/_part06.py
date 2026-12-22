"""Split part body (exec'd into package namespace) — one hazard body and the text left out of it."""

from __future__ import annotations


def _enrich_hazard_body(ir: dict[str, Any], body: str) -> None:
    """
    Read a SIGMET or AIRMET body into ``ir``.

    Text that is not read is added to ``ir["unread"]``.

    Parameters
    ----------
    ir : dict[str, Any]
        Hazard intermediate representation being filled.

    body : str
        Text after the header.
    """
    reader = TacReader(body)
    reader.take(_REGION)
    if _read_cancellation(ir, reader):
        ir["unread"] = reader.unread(_JOINING)
        return
    phenomenon = ir.get("phenomenon")
    is_va = phenomenon is not None and use_volcanic_ash_locations(str(phenomenon), body)
    volcano = reader.take(_VA_ERUPTION)
    if volcano is not None:
        lat, lon = _point_lat_lon(volcano)
        ir["volcano"] = {"name": " ".join(volcano.group("name").upper().split()), "lat": lat, "lon": lon}
    _apply_airmet_surface(ir, reader)
    _take_phenomenon(reader, phenomenon)

    segments = _VA_AREA_BOUNDARY.split(reader.text) if is_va else [reader.text]
    joining = _JOINING_TC if phenomenon == "TC" else _JOINING
    unread: list[str] = []
    areas: list[dict[str, Any]] = []
    for segment in segments:
        area = {key: ir[key] for key in _AREA_CONTEXT if key in ir}
        unread.extend(_read_area(area, segment, joining))
        areas.append(area)
    ir["unread"] = unread
    ir["stationary"] = False
    ir.update(areas[0])
    locations = [
        {key: value for key, value in area.items() if key not in _AREA_CONTEXT}
        for area in areas
        if area.get("time_indicator") == "OBSERVATION"
        and "hazard_hhmm" in area
        and "geometry" in area
        and area["geometry"]["kind"] == "polygon"
    ]
    if is_va and len(locations) == len(areas):
        for location in locations:
            location["obs_hhmm"] = location.pop("hazard_hhmm")
            if "forecast_position" in location:
                location["forecast"] = location.pop("forecast_position")
        ir["locations"] = locations
    elif len(areas) > 1:
        # Only locations can hold more than one area.
        unread.extend(" ".join(segment.replace("\x00", " ").split()) for segment in segments[1:])


def _read_cancellation(ir: dict[str, Any], reader: TacReader) -> bool:
    """
    Read a cancellation into ``ir``.

    Parameters
    ----------
    ir : dict[str, Any]
        Hazard intermediate representation being filled.
    reader : TacReader
        Text after the header.

    Returns
    -------
    bool
        True when the report is a cancellation.
    """
    cnl = reader.take(_CNL)
    if cnl is None:
        if _CNL_INCOMPLETE.search(reader.text) is not None:
            raise ValueError("incomplete CNL: cancelled validity period required")
        return False
    ir["cancel"] = True
    cnl_seq, cnl_label = _parse_sequence_token(cnl.group("cnl_seq"))
    ir["cancelled_sequence"] = cnl_seq
    if cnl_label != str(cnl_seq):
        ir["cancelled_sequence_label"] = cnl_label
    for edge in ("from", "to"):
        day, hour, minute = _parse_valid(cnl.group(f"cnl_{edge}"))
        ir[f"cancelled_{edge}_day"], ir[f"cancelled_{edge}_hour"], ir[f"cancelled_{edge}_minute"] = day, hour, minute
    # FIR-moved cancel is VA-family (root VolcanicAshSIGMET); other CNL drop phenom.
    moved = reader.take(_CNL_FIR_MOVED)
    if moved is None:
        ir.pop("phenomenon", None)
        return True
    ir["phenomenon"] = "VA"
    ir["va_cnl_fir_moved"] = True
    fir = moved.group("fir") or moved.group("fir_first")
    if fir:
        ir["va_moved_to_fir"] = fir.upper()
    return True


def _read_area(area: dict[str, Any], text: str, joining: re.Pattern[str]) -> list[str]:
    """
    Read one hazard area with its time, limits, movement and forecast position.

    Parameters
    ----------
    area : dict[str, Any]
        Area being filled. It starts with the phenomenon and the product.
    text : str
        Body text of the area, with the parts already read blanked out.
    joining : re.Pattern[str]
        Words with no value of their own.

    Returns
    -------
    list[str]
        Text that was not read.
    """
    cut = _forecast_position_start(text)
    reader, later = TacReader(text[:cut]), TacReader(text[cut:])
    is_tc = area.get("phenomenon") == "TC"
    if is_tc:
        _read_tropical_cyclone(area, reader)
    upper = reader.text.upper()
    area["intensity_change"] = "NO_CHANGE"
    for token, code in _INTENSITY.items():
        if re.search(rf"\b{token}\b", upper):
            area["intensity_change"] = code
            reader.take_all(re.compile(rf"\b{token}\b", re.IGNORECASE))
            break
    _read_time(area, reader)
    _apply_levels(area, reader)
    if cut < len(text):
        _read_forecast_position(area, later)
    # Rule SIGMET-7: a report has a forecast position or a movement, not both.
    if "forecast_position" not in area and "tropical_cyclone_forecast" not in area:
        if reader.take(re.compile(r"\bSTNR\b", re.IGNORECASE)) is not None:
            area["stationary"] = True
        _apply_motion(area, reader)
    _read_geometry(area, reader)
    if "geometry" not in area and reader.take(_NO_VA_EXP) is not None:
        area["no_va_exp"] = True
    elif "geometry" not in area and "volcano" in area:
        volcano = area["volcano"]
        area["geometry"] = {"kind": "point", "lat": volcano["lat"], "lon": volcano["lon"]}
    return [*reader.unread(joining), *later.unread(joining)]


def _forecast_position_start(text: str) -> int:
    """
    Index where the forecast position starts, for example ``FCST AT 1600Z WI ...`` after the observed area.

    Parameters
    ----------
    text : str
        Body text of one area.

    Returns
    -------
    int
        Index of the group, or the length of ``text`` when there is no forecast position.
    """
    for match in _HAZARD_TIME.finditer(text):
        before = text[: match.start()]
        if match.group("kind").upper() == "FCST" and re.search(r"\b(?:OBS|FCST)\b(?!\s*(?:AND\s*)?$)", before, re.I):
            return match.start()
    return len(text)


def _read_time(area: dict[str, Any], reader: TacReader) -> None:
    """
    Read ``OBS`` or ``FCST`` and its time.

    Parameters
    ----------
    area : dict[str, Any]
        Area being filled.
    reader : TacReader
        Body text of the area.
    """
    upper = reader.text.upper()
    if re.search(r"\bOBS\b", upper):
        area["time_indicator"] = "OBSERVATION"
    elif re.search(r"\bFCST\b", upper):
        area["time_indicator"] = "FORECAST"
    match = _HAZARD_TIME.search(reader.text)
    if match is None:
        reader.take(re.compile(r"\b(?:OBS|FCST)\b", re.IGNORECASE))
        return
    indicator = "OBSERVATION" if match.group("kind").upper() == "OBS" else "FORECAST"
    if match.group("day") or indicator != area["time_indicator"]:
        return
    if area.get("product") == "AIRMET":
        # Rules AIRMET-5a and 5b: an observation is not after, and a forecast not before, the start of validity.
        if "valid_from_hour" not in area:
            return
        hhmm = int(match.group("hhmm"))
        start = area["valid_from_hour"] * 60 + area["valid_from_minute"]
        later = (hhmm // 100 * 60 + hhmm % 100 - start + 720) % 1440 - 720
        if later and (later > 0) == (indicator == "OBSERVATION"):
            return
    area["hazard_hhmm"] = match.group("hhmm")
    reader.mark(*match.span())


def _read_tropical_cyclone(area: dict[str, Any], reader: TacReader) -> None:
    """
    Read the name, the centre and the radius of a tropical cyclone.

    Parameters
    ----------
    area : dict[str, Any]
        Area being filled.
    reader : TacReader
        Body text of the area.
    """
    name = reader.take(_TC_NAME)
    centre_only = reader.take(_TC_CENTRE_ONLY) is not None
    if name is None and not centre_only:
        return
    if name is not None:
        area["tropical_cyclone_name"] = name.group("name").title()
    position = _TC_PSN.search(reader.text)
    circle = _WI_RADIUS.search(reader.text)
    block = _WI_BLOCK.search(reader.text)
    # A point inside WI is part of the area, not the centre.
    if position is None or (block is not None and position.start() > block.start()):
        return
    lat, lon = _point_lat_lon(position)
    reader.mark(*position.span())
    area["tropical_cyclone_position"] = {"lat": lat, "lon": lon}
    if circle is not None and circle.group("lat_deg") is None and circle.group("unit").upper() == "NM":
        reader.mark(*circle.span())
        area["geometry"] = {"kind": "circle", "lat": lat, "lon": lon, "radius_nm": int(circle.group("radius"))}


def _read_geometry(area: dict[str, Any], reader: TacReader) -> None:
    """
    Read the horizontal area.

    Parameters
    ----------
    area : dict[str, Any]
        Area being filled.
    reader : TacReader
        Body text of the area.
    """
    if "geometry" in area:
        return
    vor_geometry = parse_vor_reference_geometry(reader.text.replace("\x00", "="))
    if vor_geometry is not None:
        reader.take(
            re.compile(r"\bFROM\b[^\x00=]*?(?=\s+(?:BTN|CONDS|MOV|TOPS?|AREA|DVLPG|DMSHG|LINE)\b|\x00|=|$)", re.I)
        )
        area["geometry"] = vor_geometry
        return
    geometry = _box_geometry(reader) or _line_geometry(reader) or _circle_geometry(reader) or _ring_geometry(reader)
    if geometry is None and "tropical_cyclone_position" in area:
        geometry = {"kind": "point", **area["tropical_cyclone_position"]}
    # One point does not make a line, so that text is left out whole.
    if geometry is None and re.search(r"\bLINE\b", reader.text, re.IGNORECASE) is None:
        point = reader.take(_POINT)
        if point is not None:
            lat, lon = _point_lat_lon(point)
            geometry = {"kind": "point", "lat": lat, "lon": lon}
    if geometry is not None:
        area["geometry"] = geometry


def _ring_geometry(reader: TacReader) -> dict[str, Any] | None:
    """
    Read a ring of points, with ``WI`` or without it.

    Parameters
    ----------
    reader : TacReader
        Body text of the area.

    Returns
    -------
    dict[str, Any] | None
        Polygon, or ``None``.
    """
    for pattern in (_WI_BLOCK, _BARE_RING):
        block = pattern.search(reader.text)
        geometry = _polygon_from_wi_body(block.group("body")) if block is not None else None
        if block is not None and geometry is not None:
            start = block.start("body")
            for point in _POINT.finditer(block.group("body")):
                reader.mark(start + point.start(), start + point.end())
            return geometry
    return None


def _circle_geometry(reader: TacReader) -> dict[str, Any] | None:
    """
    Read an area such as ``WI 30NM OF N5030 E01015``.

    Parameters
    ----------
    reader : TacReader
        Body text of the area.

    Returns
    -------
    dict[str, Any] | None
        Circle, or ``None``.
    """
    match = _WI_RADIUS.search(reader.text)
    if match is None or match.group("lat_deg") is None:
        return None
    reader.mark(*match.span())
    lat, lon = _point_lat_lon(match)
    return {
        "kind": "circle",
        "lat": lat,
        "lon": lon,
        "radius_nm": int(match.group("radius")),
        "radius_unit": match.group("unit").upper(),
    }


def _read_forecast_position(area: dict[str, Any], reader: TacReader) -> None:
    """
    Read the forecast position at the end of the validity period.

    Parameters
    ----------
    area : dict[str, Any]
        Area being filled.
    reader : TacReader
        Text from ``FCST AT`` on.
    """
    when = _HAZARD_TIME.search(reader.text)
    if when is None or when.group("day"):
        return
    later = TacReader(reader.text)
    later.mark(*when.span())
    if area.get("phenomenon") == "TC":
        centre = later.take(_TC_PSN)
        if centre is None:
            return
        lat, lon = _point_lat_lon(centre)
        area["tropical_cyclone_forecast"] = {"hhmm": when.group("hhmm"), "lat": lat, "lon": lon}
    else:
        position: dict[str, Any] = {"hhmm": when.group("hhmm")}
        _apply_levels(position, later)
        _read_geometry(position, later)
        if "geometry" not in position:
            if later.take(_NO_VA_EXP) is None:
                return
            position["no_va_exp"] = True
        area["forecast_position"] = position
    reader.text = later.text


def _collect_unread(ir: dict[str, Any], *, header: list[str]) -> None:
    """
    Gather the text that was left out of the whole report into ``ir["unread_lines"]``.

    Parameters
    ----------
    ir : dict[str, Any]
        Complete intermediate representation.
    header : list[str]
        Left-out text found outside the hazard bodies.
    """
    parts = [*header, *ir.pop("unread", [])]
    us_only_text = ir.setdefault("us_only_text", [])
    for area in (*ir.get("areas", [])[1:], ir.get("outlook") or {}):
        parts.extend(area.pop("unread", []))
        us_only_text.extend(area.pop("us_only_text", []))
    ir["unread_lines"] = [{"label": "", "text": text} for text in parts if text]


def _split_report(body: str) -> tuple[str, str]:
    """
    Split the body at the end of the first report, so a second report is not read as part of it.

    Parameters
    ----------
    body : str
        Text after the header.

    Returns
    -------
    tuple[str, str]
        Body of the first report, and any text after it.
    """
    end = _REPORT_END.search(body)
    if end is None:
        return body, ""
    return body[: end.start()], re.sub(r"\bNNNN\b", "", body[end.start() :]).strip(" =")


def _without_ca_gfa_text(body: str, *, structured: bool) -> tuple[str, list[str]]:
    """
    Take out the graphical area forecast text that only the Canadian profile writes.

    Parameters
    ----------
    body : str
        AIRMET hazard text.
    structured : bool
        True when the body names a graphical area forecast phenomenon.

    Returns
    -------
    tuple[str, list[str]]
        Body without that text, and the text taken out.
    """
    patterns = [_GFA_CHART]
    if structured:
        patterns += [_phenomenon_pattern(needle) for needle, _ in _CA_GFA_PHENOMENA]
        patterns += [_GFA_SFC_VIS_SM, _GFA_SFC_VIS_M, _GFA_CLOUD_BASE]
    taken: list[str] = []
    for pattern in patterns:
        match = pattern.search(body)
        if match is not None:
            taken.append(match.group(0))
            body = f"{body[: match.start()]} {body[match.end() :]}"
    return body, taken
