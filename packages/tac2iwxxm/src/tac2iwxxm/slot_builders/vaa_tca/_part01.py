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
