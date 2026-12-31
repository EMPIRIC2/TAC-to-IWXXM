"""Read the positions of an advisory."""

from __future__ import annotations

import re

from tac2iwxxm.slot_builders.vaa_tca.patterns import PSN


def read_lat_lon(token: str, *, ndigits: int | None = 2) -> tuple[float, float] | None:
    """
    Read the first position in a text.

    Parameters
    ----------
    token : str
        Text such as ``PSN N2706 W07306``.
    ndigits : int | None, optional
        Decimals to keep, or None for all.

    Returns
    -------
    tuple[float, float] | None
        Latitude and longitude, or None when there is no clear position.

    Examples
    --------
    >>> read_lat_lon("PSN N2706 W07306")
    (27.1, -73.1)
    """
    m = PSN.search(token)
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


def point_to_pair(ns: str, lat: str, ew: str, lon: str) -> tuple[float, float]:
    """
    Change degrees and minutes to degrees.

    Parameters
    ----------
    ns : str
        ``N`` or ``S``.
    lat : str
        Degrees and minutes, such as ``2706``.
    ew : str
        ``E`` or ``W``.
    lon : str
        Degrees and minutes, such as ``07306``.

    Returns
    -------
    tuple[float, float]
        Latitude and longitude with two decimals.

    Examples
    --------
    >>> point_to_pair("N", "2706", "W", "07306")
    (27.1, -73.1)
    """
    lat_f = int(lat[0:2]) + int(lat[2:4]) / 60.0
    lon_f = int(lon[0:3]) + int(lon[3:5]) / 60.0
    if ns == "S":
        lat_f = -lat_f
    if ew == "W":
        lon_f = -lon_f
    return round(lat_f, 2), round(lon_f, 2)


def position_list(points: list[tuple[float, float]]) -> str:
    """
    Write a closed ring of points.

    Parameters
    ----------
    points : list[tuple[float, float]]
        Latitude and longitude of each point.

    Returns
    -------
    str
        Numbers for ``gml:posList``.

    Examples
    --------
    >>> position_list([(1.0, 2.0), (3.0, 4.0), (5.0, 2.0)])
    '1.00 2.00 3.00 4.00 5.00 2.00 1.00 2.00'
    """
    if not points:
        return ""
    ring = list(points)
    if ring[0] != ring[-1]:
        ring.append(ring[0])
    return " ".join(f"{lat:.2f} {lon:.2f}" for lat, lon in ring)


__all__ = ["point_to_pair", "position_list", "read_lat_lon"]
