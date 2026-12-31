"""Split part body (exec'd into package namespace)."""

from __future__ import annotations


def _normalize(tac: str) -> str:
    """
    Internal helper ``_normalize``.

    Parameters
    ----------
    tac : str
        Argument ``tac``.

    Returns
    -------
    str
        Return value.
    """
    lines = [ln.strip() for ln in tac.strip().rstrip("=").splitlines() if ln.strip()]
    return " ".join(lines)


def _parse_valid(token: str) -> tuple[int, int, int]:
    """
    Internal helper ``_parse_valid``.

    Parameters
    ----------
    token : str
        Argument ``token``.

    Returns
    -------
    tuple[int, int, int]
        Return value.
    """
    return int(token[0:2]), int(token[2:4]), int(token[4:6])


def _require_ordered_valid_period(
    from_day: int,
    from_hour: int,
    from_minute: int,
    to_day: int,
    to_hour: int,
    to_minute: int,
    *,
    product: str,
) -> None:
    """
    Reject same-day VALID groups whose end is not after begin.

    Day-of-month wrap (for example ``312200/010200``) stays allowed. Same-day
    inverted or zero-length periods fail closed.

    Parameters
    ----------
    from_day, from_hour, from_minute : int
        VALID begin group.
    to_day, to_hour, to_minute : int
        VALID end group.
    product : str
        ``SIGMET`` or ``AIRMET`` for the error message.
    """
    if from_day == to_day and (to_hour, to_minute) <= (from_hour, from_minute):
        raise ValueError(f"{product} valid period end must be after begin")


def _format_pos_list(points: list[tuple[float, float]]) -> str:
    """
    Join latitude and longitude pairs for a GML position list.

    Parameters
    ----------
    points : list[tuple[float, float]]
        Vertices in latitude, longitude order.

    Returns
    -------
    str
        Space-separated positions.
    """
    return " ".join(f"{lat:.4f} {lon:.4f}" for lat, lon in points)


def _close_ring(points: list[tuple[float, float]]) -> list[tuple[float, float]]:
    """
    Repeat the first vertex so a GML linear ring is closed.

    Parameters
    ----------
    points : list[tuple[float, float]]
        Open vertex list.

    Returns
    -------
    list[tuple[float, float]]
        The same vertices with the first appended.
    """
    return [*points, points[0]]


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
    bearing = math.radians(_DIR_DEG[side])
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
    return _close_ring(left + list(reversed(right)))
