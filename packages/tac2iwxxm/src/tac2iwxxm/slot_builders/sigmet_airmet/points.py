"""Read points and close the rings that they make."""

from __future__ import annotations

import re

from tac2iwxxm.slot_builders.sigmet_airmet.patterns import POINT


def format_position_list(points: list[tuple[float, float]]) -> str:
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


def close_ring(points: list[tuple[float, float]]) -> list[tuple[float, float]]:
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


def point_lat_lon(match: re.Match[str]) -> tuple[float, float]:
    """
    Latitude and longitude of a matched point; absent minutes and seconds count as zero.

    Parameters
    ----------
    match : re.Match[str]
        Match of a pattern built on ``POINT_TEXT``.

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


def read_points(text: str) -> list[tuple[float, float]]:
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
    return [point_lat_lon(match) for match in POINT.finditer(text)]


__all__ = ["close_ring", "format_position_list", "point_lat_lon", "read_points"]
