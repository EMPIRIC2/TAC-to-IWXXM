"""Read an area that lines bound."""

from __future__ import annotations

import math
import re
from typing import Any

from tac2iwxxm.slot_builders.sigmet_airmet.patterns import ANY_POINT, DIR_DEG, SIDE
from tac2iwxxm.slot_builders.sigmet_airmet.points import close_ring, format_position_list, read_points
from tac2iwxxm.unread_text import TacReader

_LINE_SIDE_OFFSET_DEG = 0.05


_LINE_CLAUSE = re.compile(
    rf"(?:\b(?P<side>{SIDE})\s+OF\s+|\bWI\s+(?P<each_side>\d+)\s*(?P<each_unit>NM|KM)\s+OF\s+"
    r"|\b(?P<width>\d+)\s*(?P<unit>NM|KM)\s+WID\s+)?\bLINE\b"
    rf"(?P<body>(?:(?:\s+BTN)?\s+{ANY_POINT}(?:\s*-\s*{ANY_POINT})*)?)",
    re.IGNORECASE,
)


def _side_offset(side: str) -> tuple[float, float]:
    """
    Degree step toward a compass side.

    Parameters
    ----------
    side : str
        Sixteen-point compass token.

    Returns
    -------
    tuple[float, float]
        Latitude and longitude offsets in degrees.
    """
    bearing = math.radians(DIR_DEG[side])
    return (
        _LINE_SIDE_OFFSET_DEG * math.cos(bearing),
        _LINE_SIDE_OFFSET_DEG * math.sin(bearing),
    )


def _offset_vertices(
    points: list[tuple[float, float]],
    *,
    half_width_deg: float,
) -> list[tuple[float, float]]:
    """
    Build a corridor ring around a centreline.

    Parameters
    ----------
    points : list[tuple[float, float]]
        Line vertices, at least two.
    half_width_deg : float
        Half-width in degrees of latitude.

    Returns
    -------
    list[tuple[float, float]]
        Closed ring around the line.
    """

    def _normal(start: tuple[float, float], end: tuple[float, float]) -> tuple[float, float]:
        """
        Perpendicular step from one vertex to the next.

        Parameters
        ----------
        start : tuple[float, float]
            Segment start, latitude then longitude.
        end : tuple[float, float]
            Segment end, latitude then longitude.

        Returns
        -------
        tuple[float, float]
            Latitude and longitude offsets of half the corridor width.
        """
        dlat = end[0] - start[0]
        dlon = end[1] - start[1]
        length = math.hypot(dlat, dlon) or 1.0
        return (-dlon / length * half_width_deg, dlat / length * half_width_deg)

    left: list[tuple[float, float]] = []
    right: list[tuple[float, float]] = []
    last = len(points) - 1
    for index, point in enumerate(points):
        if index == 0:
            north, east = _normal(points[0], points[1])
        elif index == last:
            north, east = _normal(points[-2], points[-1])
        else:
            first = _normal(points[index - 1], point)
            second = _normal(point, points[index + 1])
            north = (first[0] + second[0]) / 2
            east = (first[1] + second[1]) / 2
        left.append((point[0] + north, point[1] + east))
        right.append((point[0] - north, point[1] - east))
    return close_ring(left + list(reversed(right)))


def line_geometry(reader: TacReader) -> dict[str, Any] | None:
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
    lines = [match for match in _LINE_CLAUSE.finditer(reader.text) if len(read_points(match.group("body"))) > 1]
    if not lines:
        return None
    first = lines[0]
    reader.mark(*first.span())
    points = read_points(first.group("body"))
    if len(lines) > 1:
        between = _area_between_lines(first, lines[1])
        if between is not None:
            reader.mark(*lines[1].span())
            return {"kind": "polygon", "pos_list": format_position_list(between)}
    side = first.group("side")
    if side:
        dlat, dlon = _side_offset(side.upper())
        ring = close_ring([*points, *((lat + dlat, lon + dlon) for lat, lon in reversed(points))])
        return {"kind": "polygon", "pos_list": format_position_list(ring)}
    half_width = _LINE_SIDE_OFFSET_DEG
    amount = first.group("each_side") or first.group("width")
    if amount:
        unit = first.group("each_unit") or first.group("unit")
        half_width = int(amount) / (111.195 if unit.upper() == "KM" else 60.0)
        if first.group("width"):
            half_width /= 2
    return {"kind": "polygon", "pos_list": format_position_list(_offset_vertices(points, half_width_deg=half_width))}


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
    line, other = read_points(first.group("body")), read_points(second.group("body"))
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
    return close_ring([*line, *other])


__all__ = ["line_geometry"]
