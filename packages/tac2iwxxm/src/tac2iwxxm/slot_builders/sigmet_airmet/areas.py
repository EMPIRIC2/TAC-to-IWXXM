"""Read the area of a hazard: a polygon, a box, a circle or the side of a line."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.geometry.reference_point import parse_vor_reference_geometry
from tac2iwxxm.slot_builders.sigmet_airmet.line_areas import line_geometry
from tac2iwxxm.slot_builders.sigmet_airmet.patterns import ANY_POINT, POINT, WI_BLOCK, WI_RADIUS
from tac2iwxxm.slot_builders.sigmet_airmet.points import close_ring, format_position_list, point_lat_lon, read_points
from tac2iwxxm.unread_text import TacReader

_SE_BOX = re.compile(
    r"\bS OF N(?P<lat>\d{1,2})\s+AND E OF W(?P<lon>\d{1,3})\b",
    re.IGNORECASE,
)


_N_OF_S = re.compile(r"\bN OF S(?P<lat>\d{1,2})\b", re.IGNORECASE)


# Read as one ring without ``WI``: three or more points joined by hyphens.
_BARE_RING = re.compile(rf"(?P<body>\b{ANY_POINT}(?:\s*-\s*{ANY_POINT}){{2,}})", re.IGNORECASE)


_BOX_SIDE = re.compile(
    r"\b(?P<side>[NSEW])\s+OF\s+(?P<hemi>[NSEW])(?P<deg>\d{2,3}?)(?P<min>\d{2})?\b(?!\s+[EW]\d)",
    re.IGNORECASE,
)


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
    pts = read_points(wi_body)
    if len(pts) < 3:
        return None
    if pts[0] != pts[-1]:
        pts = close_ring(pts)
    return {"kind": "polygon", "pos_list": format_position_list(pts)}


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
            return {"kind": "polygon", "pos_list": format_position_list(ring)}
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


def read_geometry(area: dict[str, Any], reader: TacReader) -> None:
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
    geometry = _box_geometry(reader) or line_geometry(reader) or _circle_geometry(reader) or _ring_geometry(reader)
    if geometry is None and "tropical_cyclone_position" in area:
        geometry = {"kind": "point", **area["tropical_cyclone_position"]}
    # One point does not make a line, so that text is left out whole.
    if geometry is None and re.search(r"\bLINE\b", reader.text, re.IGNORECASE) is None:
        point = reader.take(POINT)
        if point is not None:
            lat, lon = point_lat_lon(point)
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
    for pattern in (WI_BLOCK, _BARE_RING):
        block = pattern.search(reader.text)
        geometry = _polygon_from_wi_body(block.group("body")) if block is not None else None
        if block is not None and geometry is not None:
            start = block.start("body")
            for point in POINT.finditer(block.group("body")):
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
    match = WI_RADIUS.search(reader.text)
    if match is None or match.group("lat_deg") is None:
        return None
    reader.mark(*match.span())
    lat, lon = point_lat_lon(match)
    return {
        "kind": "circle",
        "lat": lat,
        "lon": lon,
        "radius_nm": int(match.group("radius")),
        "radius_unit": match.group("unit").upper(),
    }


__all__ = ["read_geometry"]
