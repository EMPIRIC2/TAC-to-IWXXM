"""Split part body (exec'd into package namespace)."""

from __future__ import annotations


def _vaa_motion(match: re.Match[str]) -> dict[str, int | float]:
    """
    Record ash-cloud direction and speed, keeping kilometres per hour distinct from knots.

    Parameters
    ----------
    match : re.Match[str]
        ``MOV`` group with a compass point, speed, and unit.

    Returns
    -------
    dict[str, int | float]
        ``motion_dir_deg`` plus either ``motion_speed_kmh`` or ``motion_speed_kt``.
    """
    recorded: dict[str, int | float] = {"motion_dir_deg": _DIR_DEG[match.group("dir").upper()]}
    speed = int(match.group("spd"))
    unit = match.group("unit").upper().replace("/", "")
    if unit == "MPS":
        recorded["motion_speed_kmh"] = round(speed * 3.6)
    elif unit == "KMH":
        recorded["motion_speed_kmh"] = speed
    else:
        recorded["motion_speed_kt"] = speed
    return recorded


def _clean(value: str) -> str:
    """
    Return a field value on one line, without the report end mark.

    Parameters
    ----------
    value : str
        Raw field value.

    Returns
    -------
    str
        Value with single spaces and no trailing ``=`` or ``$$``.
    """
    return " ".join(value.split()).rstrip("=$ ")


def _normalise_labels(text: str) -> str:
    """
    Write forecast and position labels in the template form.

    ``FCST PSN +6HR:``, a label split over two lines and a label without its
    colon all name the same template line. Text after ``RMK:`` needs the colon,
    because remarks are free text.

    Parameters
    ----------
    text : str
        Advisory TAC.

    Returns
    -------
    str
        The TAC with ``FCST VA CLD +6 HR:`` style labels.
    """
    remarks = _RMK_LABEL.search(text)
    limit = remarks.start() if remarks else len(text)

    def _label(match: re.Match[str]) -> str:
        """
        Rewrite one forecast label.

        Parameters
        ----------
        match : re.Match[str]
            ``_FCST_LABEL`` match.

        Returns
        -------
        str
            Template label, or the text unchanged when it is not a label.
        """
        hours = match.group("hours")
        if not match.group("colon") and (hours is None or match.start() > limit):
            return match.group(0)
        what = " ".join(match.group("what").upper().split())
        return f"FCST {what}: " if hours is None else f"FCST {what} +{int(hours)} HR: "

    head = _PSN_WITHOUT_COLON.sub("PSN: ", text[:limit])
    limit = len(head)
    return _FCST_LABEL.sub(_label, head + text[remarks.start() :] if remarks else head)


def _fields(
    text: str,
    *,
    known: frozenset[str] | None = None,
    unread: list[dict[str, str]] | None = None,
) -> dict[str, str]:
    """
    Split an advisory into its labelled lines.

    Parameters
    ----------
    text : str
        Advisory TAC.

    known : frozenset[str] | None, optional
        Template labels. A line with any other label, or a repeated label,
        goes to ``unread``. ``None`` accepts every label.

    unread : list[dict[str, str]] | None, optional
        Collects lines that no element is built from.

    Returns
    -------
    dict[str, str]
        Value for each label, in TAC order.
    """
    lines: list[list[str]] = []
    seen: set[str] = set()
    for raw in _normalise_labels(text).splitlines():
        line = raw.strip()
        if not line:
            continue
        in_remarks = bool(lines) and lines[-1][0] == "RMK"
        match = _FIELD_LINE.match(line)
        if match is None and not in_remarks and (forecast := _FCST_LINE.match(line)):
            # Never read it as part of the line above.
            lines.append(["FCST", forecast.group("val").strip()])
            continue
        if match:
            key = re.sub(r"\s+", " ", match.group("key").strip().upper())
            template = known is None or key in known or key.startswith("FCST ")
            # Remarks are free text: only a template label not used yet ends them.
            if not (in_remarks and (not template or key in seen)):
                lines.append([key, match.group("val").strip()])
                seen.add(key)
                continue
        if lines:
            lines[-1][1] = f"{lines[-1][1]} {line}".strip()
    out: dict[str, str] = {}
    for key, value in lines:
        if known is not None and unread is not None and (key in out or not (key in known or key.startswith("FCST "))):
            unread.append({"label": key, "text": _clean(value)})
        else:
            out[key] = value
    return out


def _parse_dtg(token: str) -> str | None:
    """
    Internal helper ``_parse_dtg``.

    Parameters
    ----------
    token : str
        Argument ``token``.

    Returns
    -------
    str | None
        Return value.
    """
    token = token.strip()
    m = _DTG_SHORT.search(token.replace(" ", ""))
    if m:
        return f"{m.group('yyyy')}-{m.group('mm')}-{m.group('dd')}T{m.group('hh')}:{m.group('mi')}:00Z"
    # DD/HHMMZ without a year: bulletin anchor or current UTC date (conversion time).
    return short_dtg_to_iso(token)


def _day_hhmm_to_iso(token: str, *, issue_iso: str) -> str | None:
    """
    Internal helper ``_day_hhmm_to_iso``.

    Parameters
    ----------
    token : str
        Argument ``token``.

    issue_iso : str
        Argument ``issue_iso``.

    Returns
    -------
    str | None
        Return value.
    """
    m = _DAY_HHMM.search(token)
    if m is None:
        return None
    issued = datetime.fromisoformat(issue_iso)
    # The TAC gives the day only: take the month that puts it nearest to the issue time.
    near: list[datetime] = []
    for month in (issued.replace(day=1) - timedelta(days=1), issued, issued.replace(day=28) + timedelta(days=4)):
        try:
            near.append(datetime(month.year, month.month, int(m["dd"]), int(m["hh"]), int(m["mi"]), tzinfo=UTC))
        except ValueError:
            continue
    if not near:
        return None
    return _iso(min(near, key=lambda when: abs(when - issued)))


def _iso(when: datetime) -> str:
    """
    Format a UTC time for IWXXM.

    Parameters
    ----------
    when : datetime
        UTC time.

    Returns
    -------
    str
        ``YYYY-MM-DDTHH:MM:SSZ``.
    """
    return when.strftime("%Y-%m-%dT%H:%M:%SZ")


def _latlon(token: str, *, ndigits: int | None = 2) -> tuple[float, float] | None:
    """
    Internal helper ``_latlon``.

    Parameters
    ----------
    token : str
        Argument ``token``.

    ndigits : int | None, optional
        Argument ``ndigits``.

    Returns
    -------
    tuple[float, float] | None
        Return value.
    """
    m = _PSN.search(token)
    if m is None:
        m = re.search(r"(?P<ns>[NS])(?P<lat>\d{4})\s+(?P<ew>[EW])(?P<lon>\d{5})", token)
    if m is None:
        return None
    lat_raw = m.group("lat")
    lon_raw = m.group("lon")
    if len(lat_raw) == 4 and len(lon_raw) == 6:
        # ``N5019 E155027``: tenths on one side only, so the longitude can be read two ways.
        return None
    if len(lat_raw) == 4:
        lat = int(lat_raw[0:2]) + int(lat_raw[2:4]) / 60.0
    else:
        lat = int(lat_raw[0:2]) + int(lat_raw[2:4]) / 60.0 + int(lat_raw[4:5]) / 600.0
    if len(lon_raw) == 5:
        lon = int(lon_raw[0:3]) + int(lon_raw[3:5]) / 60.0
    else:
        lon = int(lon_raw[0:3]) + int(lon_raw[3:5]) / 60.0 + int(lon_raw[5:6]) / 600.0
    if m.group("ns") == "S":
        lat = -lat
    if m.group("ew") == "W":
        lon = -lon
    if ndigits is None:
        return lat, lon
    return round(lat, ndigits), round(lon, ndigits)


def _point_to_pair(ns: str, lat: str, ew: str, lon: str) -> tuple[float, float]:
    """
    Internal helper ``_point_to_pair``.

    Parameters
    ----------
    ns : str
        Argument ``ns``.

    lat : str
        Argument ``lat``.

    ew : str
        Argument ``ew``.

    lon : str
        Argument ``lon``.

    Returns
    -------
    tuple[float, float]
        Return value.
    """
    lat_f = int(lat[0:2]) + int(lat[2:4]) / 60.0
    lon_f = int(lon[0:3]) + int(lon[3:5]) / 60.0
    if ns == "S":
        lat_f = -lat_f
    if ew == "W":
        lon_f = -lon_f
    return round(lat_f, 2), round(lon_f, 2)


def _pos_list(points: list[tuple[float, float]]) -> str:
    """
    Internal helper ``_pos_list``.

    Parameters
    ----------
    points : list[tuple[float, float]]
        Argument ``points``.

    Returns
    -------
    str
        Return value.
    """
    if not points:
        return ""
    ring = list(points)
    if ring[0] != ring[-1]:
        ring.append(ring[0])
    return " ".join(f"{lat:.2f} {lon:.2f}" for lat, lon in ring)


def _parse_ash_clouds(blob: str) -> list[dict[str, Any]]:
    """
    Read the ash clouds of an ``OBS VA CLD`` or ``FCST VA CLD`` value.

    Parameters
    ----------
    blob : str
        Field value.

    Returns
    -------
    list[dict[str, Any]]
        One entry for each cloud with a level and an area.
    """
    return _read_ash_clouds(blob)[0]


def _read_ash_clouds(blob: str, *, motion: bool = True) -> tuple[list[dict[str, Any]], str]:
    """
    Read ash clouds and report the text that no cloud was built from.

    Parameters
    ----------
    blob : str
        Field value.

    motion : bool, optional
        ``False`` for forecasts: the IWXXM forecast cloud has no motion, so
        ``MOV`` text counts as left out.

    Returns
    -------
    tuple[list[dict[str, Any]], str]
        The clouds, and the text left out (empty when all was read).
    """
    upper = _clean(blob).upper()
    clouds: list[dict[str, Any]] = []
    left: list[str] = []
    pos = 0
    for match in _CLOUD_CHUNK.finditer(upper):
        left.append(upper[pos : match.start()])
        pos = match.end()
        level = match.group("level")
        body = match.group("body")
        points = [
            _point_to_pair(m.group("ns"), m.group("lat"), m.group("ew"), m.group("lon")) for m in _POINT.finditer(body)
        ]
        if len(set(points)) < 3:
            # Fewer than three points enclose no area.
            left.append(match.group(0))
            continue
        cloud: dict[str, Any] = {"pos_list": _pos_list(points)}
        sfc = _SFC_FL.search(level)
        band = _FL_BAND.search(level)
        if sfc:
            cloud["lower"] = "GND"
            cloud["lower_ref"] = "SFC"
            cloud["upper_fl"] = int(sfc.group("hi"))
            cloud["upper_ref"] = "STD"
        elif band:  # pragma: no branch — CLOUD_CHUNK levels are SFC or FL band
            cloud["lower_fl"] = int(band.group("lo"))
            cloud["upper_fl"] = int(band.group("hi"))
            cloud["lower_ref"] = "STD"
            cloud["upper_ref"] = "STD"
        rest = _POINT.sub(" ", body)
        mov = _MOV.search(rest) if motion else None
        if mov:
            cloud.update(_vaa_motion(mov))
            if not mov.group("range"):
                rest = rest.replace(mov.group(0), " ")
        left.append(re.sub(r"(?<!\S)-+(?!\S)", " ", rest))
        clouds.append(cloud)
    left.append(upper[pos:])
    return clouds, " ".join(" ".join(left).split())


def _left_over(value: str, *read: re.Pattern[str]) -> str:
    """
    Return the text of a value that the given patterns do not cover.

    Parameters
    ----------
    value : str
        Field value.

    *read : re.Pattern[str]
        Patterns for the parts that were read, each used once.

    Returns
    -------
    str
        Text left out, empty when all was read.
    """
    text = _clean(value)
    for pattern in read:
        text = pattern.sub(" ", text, count=1)
    return " ".join(text.split())


def _nil_reason(value: str) -> str | None:
    """
    Return the WMO nil reason for a value the TAC says it does not have.

    Parameters
    ----------
    value : str
        Field value.

    Returns
    -------
    str | None
        ``unknown`` or ``missing``, or ``None`` when the value is not such a phrase.
    """
    return _NIL_REASON.get(_clean(value).upper())


def _next_advisory(value: str) -> dict[str, Any]:
    """
    Read ``NXT ADVISORY`` or ``NXT MSG``.

    Parameters
    ----------
    value : str
        Field value.

    Returns
    -------
    dict[str, Any]
        ``time``, ``nil_reason``, ``before`` (the time is a latest time) and
        ``read`` (``False`` when some text was left out).
    """
    text = _clean(value).upper()
    match = _NEXT_TIME.fullmatch(text)
    if match:
        return {
            "time": _parse_dtg(match.group("dtg")),
            "nil_reason": None,
            "before": bool(match.group("before")),
            "read": True,
        }
    if _NO_NEXT.search(text):
        return {"time": None, "nil_reason": "inapplicable", "before": False, "read": True}
    time = _parse_dtg(text)
    reason = None if time else "missing"
    return {"time": time, "nil_reason": reason, "before": False, "read": _nil_reason(text) is not None}


def _layer_winds(text: str) -> tuple[list[dict[str, Any]], str]:
    """
    Read the winds given when ash is not identifiable from satellite data.

    Parameters
    ----------
    text : str
        Text after ``VA NOT IDENTIFIABLE FM SATELLITE DATA``.

    Returns
    -------
    tuple[list[dict[str, Any]], str]
        One entry for each layer, and the text left out.
    """
    winds: list[dict[str, Any]] = []
    for m in _LAYER_WIND.finditer(text):
        upper_fl = int(m.group("top") or m.group("hi") or m.group("lo"))
        winds.append(
            {
                "lower_fl": None if m.group("top") else int(m.group("lo")),
                "upper_fl": upper_fl,
                "direction_deg": None if m.group("vrb") else int(m.group("dir")),
                "speed": int(m.group("spd")),
                "speed_uom": "[kn_i]" if m.group("unit") == "KT" else "m/s",
            }
        )
    return winds, " ".join(_LAYER_WIND.sub(" ", text).split())


def _read_observation(fields: dict[str, str], *, issue_iso: str, unread: list[dict[str, str]]) -> dict[str, Any]:
    """
    Read the observed (``OBS VA``) or estimated (``EST VA``) ash.

    Parameters
    ----------
    fields : dict[str, str]
        Labelled lines.

    issue_iso : str
        Advisory issue time.

    unread : list[dict[str, str]]
        Collects text that was left out.

    Returns
    -------
    dict[str, Any]
        The ``observation_*`` slots.
    """
    kind = "EST" if "EST VA DTG" in fields or "EST VA CLD" in fields else "OBS"
    raw_time = fields.get(f"{kind} VA DTG", "")
    time_iso = _day_hhmm_to_iso(raw_time, issue_iso=issue_iso)
    if f"{kind} VA DTG" in fields and not _nil_reason(raw_time):
        left_time = _left_over(raw_time, _DAY_HHMM) if time_iso else _clean(raw_time)
        if left_time or time_iso is None:
            unread.append({"label": f"{kind} VA DTG", "text": left_time})
    text = _clean(fields.get(f"{kind} VA CLD", "")).upper()
    clouds: list[dict[str, Any]] = []
    winds: list[dict[str, Any]] = []
    left = ""
    status: str | None = None
    not_identifiable = _NOT_IDENTIFIABLE.match(text)
    if not_identifiable:
        status = "NOT_IDENTIFIABLE"
        winds, left = _layer_winds(text[not_identifiable.end() :])
    elif text in {"NOT AVBL", "NOT AVAILABLE", "NOT PROVIDED"}:
        status = _FCST_STATUS[text]
    else:
        clouds, left = _read_ash_clouds(text)
        status = "PROVIDED" if clouds else None
    if left or (status is None and f"{kind} VA CLD" in fields):
        unread.append({"label": f"{kind} VA CLD", "text": left})
    if kind == "EST":
        # A report has one of the two. Say so when both are there.
        unread.extend(
            {"label": key, "text": _clean(fields[key])} for key in ("OBS VA DTG", "OBS VA CLD") if key in fields
        )
    return {
        "observation_time": time_iso,
        "observation_estimated": kind == "EST",
        "observation_status": status,
        "observation_clouds": clouds,
        "observation_winds": winds,
    }


def _read_ash_forecasts(
    fields: dict[str, str],
    *,
    issue_iso: str,
    observed_iso: str | None,
    unread: list[dict[str, str]],
) -> list[dict[str, Any]]:
    """
    Read every ``FCST VA CLD`` line.

    Parameters
    ----------
    fields : dict[str, str]
        Labelled lines.

    issue_iso : str
        Advisory issue time.

    observed_iso : str | None
        Observation time. A forecast line without its own time is that many
        hours after it, as in the WMO example ``FVFE01RJTD-1720``.

    unread : list[dict[str, str]]
        Collects text that was left out.

    Returns
    -------
    list[dict[str, Any]]
        One entry for each forecast that was read.
    """
    forecasts: list[dict[str, Any]] = []
    for label, raw in fields.items():
        if not label.startswith("FCST "):
            continue
        parts = _clean(raw).upper()
        hours_m = re.search(r"\+(\d+) HR$", label)
        hours = int(hours_m.group(1)) if hours_m else None
        time_iso = None
        day_time = _DAY_HHMM.match(parts)
        if day_time:
            time_iso = _day_hhmm_to_iso(day_time.group(0), issue_iso=issue_iso)
        elif hours is not None and observed_iso is not None:
            time_iso = _iso(datetime.fromisoformat(observed_iso) + timedelta(hours=hours))
        body = parts[day_time.end() :].strip() if day_time and time_iso else parts
        status = _FCST_STATUS.get(body)
        clouds: list[dict[str, Any]] = []
        if status is None:
            clouds, left = _read_ash_clouds(body, motion=False)
            if not clouds:
                unread.append({"label": label, "text": parts})
                continue
            if left:
                unread.append({"label": label, "text": left})
            if time_iso is None:
                # An ash cloud with no time: the hours have no place in the IWXXM.
                unread.append({"label": label, "text": f"+{hours} HR" if hours is not None else ""})
        forecasts.append({"hours": hours, "time": time_iso, "status": status or "PROVIDED", "clouds": clouds})
    return forecasts


def _parse_eruption(details: str) -> tuple[str | None, str]:
    """
    Internal helper ``_parse_eruption``.

    Parameters
    ----------
    details : str
        Argument ``details``.

    Returns
    -------
    tuple[str | None, str]
        Return value.
    """
    text = " ".join(details.split())
    m = _ERUPTION_AT.search(text)
    if not m:
        return None, text
    return _parse_dtg(m.group("dtg")), m.group("rest").strip()


def _check_status(fields: dict[str, str], unread: list[dict[str, str]]) -> None:
    """
    Report a ``STATUS`` line that is neither a test nor an exercise.

    ``convert`` sets ``permissibleUsage`` from ``TEST`` and ``EXER``.

    Parameters
    ----------
    fields : dict[str, str]
        Labelled lines.

    unread : list[dict[str, str]]
        Collects text that was left out.
    """
    status = _clean(fields.get("STATUS", "TEST")).upper()
    if status not in {"TEST", "EXER", "EXERCISE"}:
        unread.append({"label": "STATUS", "text": status})


def parse_vaa(tac: str, *, product: str = "VAA") -> dict[str, Any]:
    """
    Parse a Volcanic Ash Advisory TAC into IR.

    Parameters
    ----------
    tac : str
        VAA TAC text.

    product : str, optional
        Expected ``VAA``.

    Returns
    -------
    dict[str, Any]
        A Volcanic Ash Advisory TAC into IR.
    """
    if product.upper() != "VAA":
        raise ValueError(f"product mismatch: expected VAA, found {product}")

    text = tac.strip()
    if "VA ADVISORY" not in text.upper():
        raise ValueError("unable to parse VAA: missing VA ADVISORY header")

    unread: list[dict[str, str]] = []
    fields = _fields(text, known=_VAA_LABELS, unread=unread)
    dtg = fields.get("DTG")
    issue = _parse_dtg(dtg or "") if dtg else None
    if issue is None:
        raise ValueError("unable to parse VAA DTG")
    _check_status(fields, unread)

    psn = _latlon(fields.get("PSN", ""))
    psn_nil = None
    if psn is None and "PSN" in fields:
        psn_nil = _nil_reason(fields["PSN"])
        if psn_nil is None:
            psn_nil = "missing"
            unread.append({"label": "PSN", "text": _clean(fields["PSN"])})
    elif psn and (left_psn := _left_over(fields["PSN"], _PSN)):
        unread.append({"label": "PSN", "text": left_psn})

    # SOURCE ELEV is the 2025 template name; earlier templates write SUMMIT ELEV.
    elev_label = "SOURCE ELEV" if "SOURCE ELEV" in fields else "SUMMIT ELEV"
    elev = _clean(fields.get(elev_label, "")).upper()
    elev_match = _ELEVATION.fullmatch(elev)
    elev_value = int(elev_match.group("value")) if elev_match else None
    elev_unit = elev_match.group("unit") if elev_match else None
    elev_nil = None
    if elev_match is None and elev_label in fields:
        elev_nil = _nil_reason(elev)
        if elev_nil is None:
            elev_nil = "missing"
            unread.append({"label": elev_label, "text": elev})

    eruption_date, eruption_details = _parse_eruption(fields.get("ERUPTION DETAILS", ""))

    observation = _read_observation(fields, issue_iso=issue, unread=unread)
    forecasts = _read_ash_forecasts(
        fields, issue_iso=issue, observed_iso=observation["observation_time"], unread=unread
    )

    remarks = " ".join(fields.get("RMK", "").split())
    remarks_nil = not remarks or remarks.upper() == "NIL"

    next_adv = _next_advisory(fields["NXT ADVISORY"]) if "NXT ADVISORY" in fields else {"read": True}
    if not next_adv["read"]:
        unread.append({"label": "NXT ADVISORY", "text": _clean(fields["NXT ADVISORY"])})

    return {
        "ir_version": 1,
        "product": "VAA",
        # F26 theme V2 / TC-F26-006 - advisory root under product=vaa (never VolcanicAshSIGMET).
        "iwxxm_root": "VolcanicAshAdvisory",
        "issue_time": issue,
        "vaac": fields.get("VAAC", "UNKNOWN"),
        "volcano": fields.get("VOLCANO", "UNKNOWN"),
        "area": fields.get("AREA", ""),
        "advisory_number": fields.get("ADVISORY NR", ""),
        "information_source": fields.get("INFO SOURCE", ""),
        "eruption_details": eruption_details,
        "eruption_date": eruption_date,
        "lat": psn[0] if psn else None,
        "lon": psn[1] if psn else None,
        "position_nil_reason": psn_nil,
        "source_elevation_m": elev_value if elev_unit == "M" else None,
        "source_elevation_ft": elev_value if elev_unit == "FT" else None,
        "source_elevation_nil_reason": elev_nil,
        "area_nil_reason": _nil_reason(fields.get("AREA", "")),
        "advisory_number_nil_reason": _nil_reason(fields.get("ADVISORY NR", "")),
        "information_source_nil_reason": _nil_reason(fields.get("INFO SOURCE", "")),
        "eruption_details_nil_reason": _nil_reason(eruption_details),
        **observation,
        "forecasts": forecasts,
        "remarks": "" if remarks_nil else remarks,
        "remarks_nil": remarks_nil,
        "next_advisory_time": next_adv.get("time"),
        "next_advisory_before": next_adv.get("before", False),
        "next_advisory_nil_reason": next_adv.get("nil_reason"),
        "unread_lines": unread,
        "raw": text,
    }
