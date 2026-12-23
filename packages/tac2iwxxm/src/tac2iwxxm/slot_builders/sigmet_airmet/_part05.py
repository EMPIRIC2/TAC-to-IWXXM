"""Split part body (exec'd into package namespace) — groups of a hazard body."""

from __future__ import annotations


def _detect_phenomenon(body: str, table: tuple[tuple[str, str], ...]) -> str | None:
    """
    Return the code of the phenomenon that comes first in the text, or ``None`` when there is none.

    Parameters
    ----------
    body : str
        Hazard body text.

    table : tuple[tuple[str, str], ...]
        Needle → IR code pairs, longest / most specific first.

    Returns
    -------
    str | None
        Matched IR phenomenon code, or ``None`` (do not invent ``TS``).
    """
    found = [(match.start(), code) for needle, code in table if (match := _phenomenon_pattern(needle).search(body))]
    # Of two needles at one place the first in the table is the most specific.
    return min(found, key=lambda item: item[0])[1] if found else None


@cache
def _phenomenon_pattern(needle: str) -> re.Pattern[str]:
    """
    Pattern of a phenomenon as whole words, so ``VA`` is not found in ``RIVADAVIA``.

    Parameters
    ----------
    needle : str
        Phenomenon text such as ``SEV TURB``.

    Returns
    -------
    re.Pattern[str]
        Pattern that allows any spacing.
    """
    return re.compile(rf"(?<!\w){r'\s+'.join(map(re.escape, needle.split()))}(?!\w)", re.IGNORECASE)


def _take_phenomenon(reader: TacReader, phenomenon: str | None) -> None:
    """
    Mark the name of the phenomenon as read, so only a second phenomenon is left over.

    Parameters
    ----------
    reader : TacReader
        SIGMET or AIRMET body text.
    phenomenon : str | None
        Phenomenon code of the report. ``TC`` and ``VA`` are read with their own groups.
    """
    for needle, code in (*_SIG_PHENOMENA, *_AIR_PHENOMENA):
        if code == phenomenon and code not in {"TC", "VA"}:
            reader.take_all(_phenomenon_pattern(needle))


def _point_lat_lon(match: re.Match[str]) -> tuple[float, float]:
    """
    Latitude and longitude of a matched point; absent minutes and seconds count as zero.

    Parameters
    ----------
    match : re.Match[str]
        Match of a pattern built on ``_POINT_TEXT``.

    Returns
    -------
    tuple[float, float]
        Latitude and longitude in degrees, south and west negative.
    """
    groups = match.groupdict()

    def _degrees(axis: str) -> float:
        """
        Degrees of one axis.

        Parameters
        ----------
        axis : str
            ``lat`` or ``lon``.

        Returns
        -------
        float
            Unsigned degrees.
        """
        minutes, seconds = (int(groups.get(f"{axis}_{part}") or 0) for part in ("min", "sec"))
        return int(groups[f"{axis}_deg"]) + minutes / 60.0 + seconds / 3600.0

    lat, lon = _degrees("lat"), _degrees("lon")
    if (groups.get("lat_hemi") or "N").upper() == "S":
        lat = -lat
    if (groups.get("lon_hemi") or "E").upper() == "W":
        lon = -lon
    if abs(lat) > 90.0 or abs(lon) > 180.0:
        raise ValueError(f"coordinate out of range: lat={lat}, lon={lon}")
    return lat, lon


def _points(text: str) -> list[tuple[float, float]]:
    """
    Every point in ``text``.

    Parameters
    ----------
    text : str
        Part of a hazard body.

    Returns
    -------
    list[tuple[float, float]]
        Latitude and longitude pairs in text order.
    """
    return [_point_lat_lon(match) for match in _POINT.finditer(text)]


def _polygon_from_wi_body(wi_body: str) -> dict[str, Any] | None:
    """
    Polygon through the points of an area.

    Parameters
    ----------
    wi_body : str
        Text that lists the vertices.

    Returns
    -------
    dict[str, Any] | None
        Closed polygon, or ``None`` with fewer than three points.
    """
    pts = _points(wi_body)
    if len(pts) < 3:
        return None
    if pts[0] != pts[-1]:
        pts = _close_ring(pts)
    return {"kind": "polygon", "pos_list": _format_pos_list(pts)}


def _apply_motion(ir: dict[str, Any], reader: TacReader) -> None:
    """
    Record movement direction and speed, keeping kilometres per hour distinct from knots.

    Parameters
    ----------
    ir : dict
        Hazard intermediate representation being filled.
    reader : TacReader
        SIGMET or AIRMET body text.

    Returns
    -------
    None
        ``ir`` is updated in place when a movement group matches.
    """
    if ir.get("stationary"):
        return
    mov = reader.take(_MOV)
    if mov is None:
        return
    degrees: float = _DIR_DEG[mov.group("dir").upper()]
    if mov.group("dir2"):
        degrees = direction_midpoint(degrees, _DIR_DEG[mov.group("dir2").upper()])
    ir["motion_dir_deg"] = degrees
    if mov.group("spd") is None:
        return
    speed = int(mov.group("spd"))
    unit = mov.group("unit").upper().replace("/", "")
    if unit == "MPS":
        ir["motion_speed_kmh"] = round(speed * 3.6)
    elif unit == "KMH":
        ir["motion_speed_kmh"] = speed
    else:
        ir["motion_speed_kt"] = speed


def _apply_levels(ir: dict[str, Any], reader: TacReader) -> None:
    """
    Record the vertical limits of an area.

    Parameters
    ----------
    ir : dict
        Hazard intermediate representation being filled.
    reader : TacReader
        SIGMET or AIRMET body text.
    """
    frzlvl_band = _FRZLVL_BAND.search(reader.text)
    inline_frz = reader.take(_INLINE_FRZLVL)
    if inline_frz is not None:
        ir["inline_frzlvl_lo"] = int(inline_frz.group("lo"))
        ir["inline_frzlvl_hi"] = int(inline_frz.group("hi"))
        # Only the US profile has an element for both freezing levels.
        ir["us_only_text"] = [inline_frz.group(0)]
    if frzlvl_band is not None:
        ir["lower_surface"] = "FRZLVL"
        ir["upper_fl"] = int(frzlvl_band.group("fl"))
        # With no height for the freezing level, the lower limit stays unread.
        height_known = inline_frz is not None
        reader.mark(frzlvl_band.start("rest") if not height_known else frzlvl_band.start(), frzlvl_band.end())
        return
    between = reader.take(_LEVEL_BETWEEN)
    if between is not None:
        ir["lower_fl"], ir["upper_fl"] = int(between.group("lo")), int(between.group("hi"))
        return
    band = _LEVEL_BAND.search(reader.text)
    if band is not None and _apply_level_band(ir, band):
        reader.mark(*band.span())
        return
    top = reader.take(_LEVEL_TOP)
    if top is not None:
        side = top.group("top_side") or top.group("side")
        if side:
            ir["top_qualifier"] = side.upper()
        if top.group("fl"):
            ir["top_fl"] = int(top.group("fl"))
        else:
            ir["upper_ft"], ir["upper_unit"] = int(top.group("height")), top.group("unit").upper()
        return
    single = reader.take(_LEVEL_SINGLE)
    if single is None:
        return
    if single.group("fl"):
        ir["lower_fl"] = ir["upper_fl"] = int(single.group("fl"))
    else:
        ir["lower_ft"] = ir["upper_ft"] = int(single.group("height"))
        ir["lower_unit"] = ir["upper_unit"] = single.group("unit").upper()


def _apply_level_band(ir: dict[str, Any], band: re.Match[str]) -> bool:
    """
    Record a lower and an upper limit such as ``SFC/9000FT`` or ``FL250/370``.

    Parameters
    ----------
    ir : dict
        Hazard intermediate representation being filled.
    band : re.Match[str]
        Match of ``_LEVEL_BAND``.

    Returns
    -------
    bool
        False when a number has no unit, for example ``4000/120``.
    """
    lo_unit = band.group("lo_unit") or (band.group("hi_unit") if band.group("lo") else None)
    if band.group("hi_fl") and not band.group("hi_fl_mark") and not band.group("lo_fl"):
        return False
    if band.group("lo") and not lo_unit:
        return False
    if band.group("surface"):
        ir["lower_surface"] = "SFC"
    elif band.group("lo_fl"):
        ir["lower_fl"] = int(band.group("lo_fl"))
    else:
        ir["lower_ft"], ir["lower_unit"] = int(band.group("lo")), str(lo_unit).upper()
    if band.group("hi_fl"):
        ir["upper_fl"] = int(band.group("hi_fl"))
    else:
        ir["upper_ft"], ir["upper_unit"] = int(band.group("hi")), band.group("hi_unit").upper()
    return True


def _apply_airmet_surface(ir: dict[str, Any], reader: TacReader) -> None:
    """
    Record surface visibility, cloud layer and surface wind, which only an AIRMET has.

    Parameters
    ----------
    ir : dict
        AIRMET intermediate representation being filled.
    reader : TacReader
        AIRMET body text.
    """
    visibility = reader.take(_SURFACE_VISIBILITY)
    if visibility is not None:
        ir["surface_visibility"] = {
            "metres": int(visibility.group("vis")),
            "causes": re.findall(r"\w+", visibility.group("cause").upper()),
        }
    cloud = reader.take(_CLOUD_LAYER)
    if cloud is not None:
        ir["cloud_layer"] = {
            "base": None if cloud.group("surface") else int(cloud.group("base")),
            "top": int(cloud.group("top")),
            "unit": cloud.group("unit").upper(),
            "above": cloud.group("above") is not None,
        }
    wind = reader.take(_SURFACE_WIND)
    if wind is not None:
        ir["surface_wind"] = {
            "degrees": int(wind.group("dir")),
            "speed": int(wind.group("spd")),
            "unit": wind.group("unit").upper(),
        }


def _line_geometry(reader: TacReader) -> dict[str, Any] | None:
    """
    Read one or two lines of coordinates as a surface ring.

    A stated width becomes a corridor. A compass side, such as ``E OF LINE``,
    becomes a thin ring on that side: it is the line, not the whole FIR. Two lines
    that face each other, such as ``NW OF LINE`` and ``SE OF LINE``, give the area between them.

    Parameters
    ----------
    reader : TacReader
        SIGMET or AIRMET body text.

    Returns
    -------
    dict[str, Any] | None
        Polygon, or ``None`` when no line has two points.
    """
    lines = [match for match in _LINE_CLAUSE.finditer(reader.text) if len(_points(match.group("body"))) > 1]
    if not lines:
        return None
    first = lines[0]
    reader.mark(*first.span())
    points = _points(first.group("body"))
    if len(lines) > 1:
        between = _area_between_lines(first, lines[1])
        if between is not None:
            reader.mark(*lines[1].span())
            return {"kind": "polygon", "pos_list": _format_pos_list(between)}
    side = first.group("side")
    if side:
        dlat, dlon = _side_offset(side.upper())
        ring = _close_ring([*points, *((lat + dlat, lon + dlon) for lat, lon in reversed(points))])
        return {"kind": "polygon", "pos_list": _format_pos_list(ring)}
    half_width = _LINE_SIDE_OFFSET_DEG
    amount = first.group("each_side") or first.group("width")
    if amount:
        unit = first.group("each_unit") or first.group("unit")
        half_width = int(amount) / (111.195 if unit.upper() == "KM" else 60.0)
        if first.group("width"):
            half_width /= 2
    return {"kind": "polygon", "pos_list": _format_pos_list(_offset_vertices(points, half_width_deg=half_width))}


def _area_between_lines(first: re.Match[str], second: re.Match[str]) -> list[tuple[float, float]] | None:
    """
    Ring between two lines when each lies on the stated side of the other.

    Parameters
    ----------
    first : re.Match[str]
        First match of ``_LINE_CLAUSE``.
    second : re.Match[str]
        Second match of ``_LINE_CLAUSE``.

    Returns
    -------
    list[tuple[float, float]] | None
        Closed ring, or ``None`` when the lines do not face each other.
    """
    if not first.group("side") or not second.group("side"):
        return None
    line, other = _points(first.group("body")), _points(second.group("body"))
    middle, other_middle = ([sum(axis) / len(pts) for axis in zip(*pts, strict=True)] for pts in (line, other))
    apart = (other_middle[0] - middle[0], other_middle[1] - middle[1])
    first_side, second_side = _side_offset(first.group("side").upper()), _side_offset(second.group("side").upper())
    if apart[0] * first_side[0] + apart[1] * first_side[1] <= 0:
        return None
    if apart[0] * second_side[0] + apart[1] * second_side[1] >= 0:
        return None
    # Join the ends that are close together, so the ring does not cross itself.
    if math.dist(line[-1], other[0]) + math.dist(line[0], other[-1]) > math.dist(line[-1], other[-1]) + math.dist(
        line[0], other[0]
    ):
        other.reverse()
    return _close_ring([*line, *other])


def _box_geometry(reader: TacReader) -> dict[str, Any] | None:
    """
    Read an area given by latitudes and longitudes such as ``N OF N2220 AND S OF N2551``.

    Parameters
    ----------
    reader : TacReader
        SIGMET or AIRMET body text.

    Returns
    -------
    dict[str, Any] | None
        Box when all four sides are given. Two WMO example forms with fewer sides
        keep the box that the WMO example draws. ``None`` for any other text.
    """
    sides = {match.group("side").upper(): match for match in _BOX_SIDE.finditer(reader.text)}
    if len(sides) == 4:
        limits: dict[str, float] = {}
        for side, match in sides.items():
            degrees = int(match.group("deg")) + int(match.group("min") or 0) / 60.0
            limits[side] = -degrees if match.group("hemi").upper() in "SW" else degrees
        if limits["N"] < limits["S"] and limits["E"] < limits["W"]:
            for match in sides.values():
                reader.mark(*match.span())
            south, north, west, east = limits["N"], limits["S"], limits["E"], limits["W"]
            ring = [(south, west), (south, east), (north, east), (north, west), (south, west)]
            return {"kind": "polygon", "pos_list": _format_pos_list(ring)}
    if len(sides) == 2:
        se_box = reader.take(_SE_BOX)
        if se_box is not None:
            lat, lon = float(se_box.group("lat")), -float(se_box.group("lon"))
            # WMO A6-1a-TS style box south/east of the reference lines.
            return {
                "kind": "polygon",
                "pos_list": f"{lat:.1f} {lon:.1f} {lat - 4:.1f} {lon:.1f} {lat - 4:.1f} {lon + 4:.1f} {lat:.1f} {lon + 4:.1f} {lat:.1f} {lon:.1f}",
            }
    if len(sides) == 1:
        n_of_s = reader.take(_N_OF_S)
        if n_of_s is not None:
            # Vendor airmet-A6-1a-TS box north of Slat (lat…lat+10, lon 50…70).
            lat = -float(n_of_s.group("lat"))
            return {
                "kind": "polygon",
                "pos_list": f"{lat:.1f} 50.0 {lat:.1f} 70.0 {lat + 10:.1f} 70.0 {lat + 10:.1f} 50.0 {lat:.1f} 50.0",
            }
    return None
