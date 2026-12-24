"""Split part body (exec'd into package namespace)."""

from __future__ import annotations


def _parse_until_token(until: str, *, issue_day: int | None = None) -> tuple[int, int, int]:
    """
    Internal helper ``_parse_until_token``.

    Parameters
    ----------
    until : str
        Argument ``until``.

    issue_day : int | None, optional
        Day of month from the bulletin heading when ``until`` is ``hhmm``.

    Returns
    -------
    tuple[int, int, int]
        Return value.
    """
    if len(until) >= 6:
        return int(until[0:2]), int(until[2:4]), int(until[4:6])
    hour = int(until[0:2])
    minute = int(until[2:4])
    return issue_day if issue_day is not None else 9, hour, minute


def _attach_us_airmet_hazard(ir: dict[str, Any]) -> None:
    """
    Internal helper ``_attach_us_airmet_hazard``.

    Parameters
    ----------
    ir : dict[str, Any]
        Argument ``ir``.
    """
    phen = ir.get("phenomenon")
    if phen == "SFC_VIS" and (ir.get("conus_series") or re.search(r"\bIFR\b", str(ir.get("raw", "")), re.I)):
        ir["us_airmet_hazard"] = {
            "href": _NWS_HAZARD_IFR,
            "causing_ifr_conditions": True,
        }


def _split_airmet_main_and_outlook(body: str) -> tuple[str, str | None]:
    """
    Internal helper ``_split_airmet_main_and_outlook``.

    Parameters
    ----------
    body : str
        Argument ``body``.

    Returns
    -------
    tuple[str, str | None]
        Return value.
    """
    match = re.search(r"\bOTLK\b", body, flags=re.IGNORECASE)
    if match is None:
        return body, None
    return body[: match.start()].strip(), body[match.start() :].strip()


def _split_frzlvl_section(body: str) -> tuple[str, str | None]:
    """
    Internal helper ``_split_frzlvl_section``.

    Parameters
    ----------
    body : str
        Argument ``body``.

    Returns
    -------
    tuple[str, str | None]
        Return value.
    """
    match = _FRZLVL_SECTION.search(body)
    if match is None:
        return body, None
    return body[: match.start()].strip(), body[match.start() :].strip()


def _strip_conus_airmet_lead(body: str) -> str:
    """
    Internal helper ``_strip_conus_airmet_lead``.

    Parameters
    ----------
    body : str
        Argument ``body``.

    Returns
    -------
    str
        Return value.
    """
    if not _CONUS_AIR_LEAD.match(body):
        return body
    from_match = re.search(r"\bFROM\b", body, flags=re.IGNORECASE)
    if from_match is not None:
        return body[from_match.start() :].strip()
    bounded = re.search(r"\bBOUNDED BY\b", body, flags=re.IGNORECASE)
    if bounded is not None:
        return body[bounded.start() :].strip()
    mod_match = re.search(r"\bMOD\s+", body, flags=re.IGNORECASE)
    if mod_match is not None:
        return body[mod_match.start() :].strip()
    return body


def _phenomenon_from_conus_for_text(for_text: str) -> str:
    """
    Internal helper ``_phenomenon_from_conus_for_text``.

    Parameters
    ----------
    for_text : str
        Argument ``for_text``.

    Returns
    -------
    str
        Return value.
    """
    upper = for_text.upper()
    if "ICE" in upper:
        return "MOD_ICE"
    if "TURB" in upper:
        return "MOD_TURB"
    if "IFR" in upper or "VIS" in upper:
        return "SFC_VIS"
    if "MTN" in upper and "OBSC" in upper:
        return "MT_OBSC"
    # CONUS FOR-text may omit a catalog token; keep a stable default for that path only.
    return _detect_phenomenon(for_text, _AIR_PHENOMENA) or "TS"


def _frzlvl_boundary(text: str, *, closed: bool) -> dict[str, Any]:
    """
    Read the points of a freezing level.

    Parameters
    ----------
    text : str
        Points from navigation aids, such as ``GLD-SLN-30W BDF``.
    closed : bool
        True for ``BOUNDED BY``. Points after ``ALG`` make a line, which can end where it starts.

    Returns
    -------
    dict[str, Any]
        ``pos_list`` and ``closed``, or nothing when a point is not known or there is only one.
    """
    try:
        geometry = parse_vor_reference_geometry(f"FROM {text}")
    except (UnknownVOR, ValueError):
        return {}
    if geometry is None or geometry["kind"] != "polygon":
        return {}
    points = geometry["reference_points"]
    if closed or points[0] == points[-1]:
        return {"pos_list": geometry["pos_list"], "closed": True}
    # The parser adds the first point again to close the ring.
    return {"pos_list": " ".join(geometry["pos_list"].split()[:-2]), "closed": False}


def _parse_frzlvl_section(text: str) -> dict[str, Any]:
    """
    Read the part of an AIRMET that starts with ``FRZLVL...``.

    Parameters
    ----------
    text : str
        Text of the part.

    Returns
    -------
    dict[str, Any]
        Range of the freezing level, ``isopleths``, and the ``unread`` points.
    """
    isopleths: list[dict[str, Any]] = []
    section: dict[str, Any] = {"isopleths": isopleths, "multiple_levels": False, "unread": []}
    ranging = _FRZLVL_RANGING.search(text)
    if ranging is not None:
        section["ranging_from"] = ranging.group("from").upper()
        section["ranging_to"] = int(ranging.group("to"))
    multi = _MULT_FRZLVL.search(text)
    if multi is not None:
        section["multiple_levels"] = True
        section["multi_lo"] = int(multi.group("lo"))
        section["multi_hi"] = int(multi.group("hi"))
        section["multi_boundary"] = {}
        if multi.group("boundary"):
            section["multi_boundary"] = _frzlvl_boundary(multi.group("boundary"), closed=True)
            if not section["multi_boundary"]:
                section["unread"].append(multi.group("boundary"))
    for match in _FRZLVL_ALG.finditer(text):
        boundary = match.group("boundary").strip()
        places = _frzlvl_boundary(boundary, closed=False)
        if not places:
            section["unread"].append(boundary)
        isopleths.append({"alt": match.group("alt").upper(), "boundary": boundary, **places})
    return section


def _try_parse_conus_airmet(text: str) -> dict[str, Any] | None:
    """
    Internal helper ``_try_parse_conus_airmet``.

    Parameters
    ----------
    text : str
        Argument ``text``.

    Returns
    -------
    dict[str, Any] | None
        Return value.
    """
    match = _CONUS_AIRMET.match(text)
    if match is None:
        return None
    until_day, until_hour, until_minute = _parse_until_token(match.group("until"))
    issue_day, issue_hour, issue_minute = until_day, until_hour, until_minute
    if match.group("issue"):
        issue_day, issue_hour, issue_minute = _parse_valid(match.group("issue"))
    elif match.group("wmo_time"):
        issue_day, issue_hour, issue_minute = _parse_valid(match.group("wmo_time"))
    fir = (match.group("faa_zone") or match.group("wmo_cccc") or "KKCI").upper()
    mwo = (match.group("wmo_cccc") or "KKCI").upper()
    full_body = match.group("body").strip()
    body = _strip_conus_airmet_lead(full_body)
    return {
        "fir": fir,
        "mwo": mwo,
        "sequence": int(match.group("upd")),
        "valid_from_day": issue_day,
        "valid_from_hour": issue_hour,
        "valid_from_minute": issue_minute,
        "valid_to_day": until_day,
        "valid_to_hour": until_hour,
        "valid_to_minute": until_minute,
        "phenomenon": _phenomenon_from_conus_for_text(match.group("for_text")),
        "fir_name": fir,
        "conus_series": match.group("series").upper(),
        "conus_update": int(match.group("upd")),
        "conus_for_text": match.group("for_text").strip(),
        "header_style": "conus_updt",
        "body": body,
        "left_out": [match.group("series").upper(), full_body[: len(full_body) - len(body)].strip()],
    }


def _split_airmet_areas(body: str) -> list[str]:
    """
    Internal helper ``_split_airmet_areas``.

    Parameters
    ----------
    body : str
        Argument ``body``.

    Returns
    -------
    list[str]
        Return value.
    """
    segments = [segment.strip() for segment in _AIR_AREA_BOUNDARY.split(body) if segment.strip()]
    return segments if len(segments) > 1 else [body]


def _airmet_area_ir(segment: str, *, default_phenomenon: str | None = None) -> dict[str, Any]:
    """
    Internal helper ``_airmet_area_ir``.

    Parameters
    ----------
    segment : str
        Argument ``segment``.

    default_phenomenon : str | None, optional
        Argument ``default_phenomenon``.

    Returns
    -------
    dict[str, Any]
        Return value.
    """
    area: dict[str, Any] = {"product": "AIRMET"}
    area_phenomenon = default_phenomenon or _detect_phenomenon(segment, _AIR_PHENOMENA)
    if area_phenomenon is not None:
        area["phenomenon"] = area_phenomenon
    _enrich_hazard_body(area, segment)
    return area


def _parse_airmet_outlook(outlook_text: str, *, default_phenomenon: str) -> dict[str, Any]:
    """
    Internal helper ``_parse_airmet_outlook``.

    Parameters
    ----------
    outlook_text : str
        Argument ``outlook_text``.

    default_phenomenon : str
        Argument ``default_phenomenon``.

    Returns
    -------
    dict[str, Any]
        Return value.
    """
    match = _OTLK_VALID.search(outlook_text)
    if match is None:
        raise ValueError("unable to parse AIRMET outlook valid period")
    from_hhmm = match.group("from")
    to_hhmm = match.group("to")
    tail = outlook_text[match.end() :].strip()
    if tail.startswith("..."):
        tail = tail[3:].strip()
    outlook = _airmet_area_ir(tail, default_phenomenon=default_phenomenon)
    outlook["valid_from_hour"] = int(from_hhmm[0:2])
    outlook["valid_from_minute"] = int(from_hhmm[2:4])
    outlook["valid_to_hour"] = int(to_hhmm[0:2])
    outlook["valid_to_minute"] = int(to_hhmm[2:4])
    return outlook
