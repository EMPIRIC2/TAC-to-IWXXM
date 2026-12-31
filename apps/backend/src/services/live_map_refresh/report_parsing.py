"""Turn rows of the aviation weather feed into live map reports."""

from __future__ import annotations

import hashlib
import re
from datetime import UTC, datetime
from typing import cast

from ..live_map_cache import LiveMapReport


def _sequence(value: object) -> list[object] | None:
    """Copy a JSON array into a list of objects.

    Parameters
    ----------
    value : object
        Candidate array or tuple.

    Returns
    -------
    list[object] | None
        The list, or None when ``value`` is not a sequence of values.
    """
    if isinstance(value, list):
        return cast("list[object]", value)
    if isinstance(value, tuple):
        return list(cast("tuple[object, ...]", value))
    return None


def _mapping(value: object) -> dict[str, object] | None:
    """Copy a JSON object into a string-keyed mapping.

    Parameters
    ----------
    value : object
        Candidate object.

    Returns
    -------
    dict[str, object] | None
        The mapping, or None when ``value`` is not an object.
    """
    if not isinstance(value, dict):
        return None
    raw = cast("dict[object, object]", value)
    mapped: dict[str, object] = {}
    for key, item in raw.items():
        mapped[str(key)] = item
    return mapped


def _point(item: object) -> tuple[float, float] | None:
    """Read one latitude, longitude pair.

    Parameters
    ----------
    item : object
        A ``lat``/``lon`` object or a ``[lon, lat]`` pair.

    Returns
    -------
    tuple[float, float] | None
        The pair, or None when the item is not a point.
    """
    mapping = _mapping(item)
    if mapping is not None:
        lat = mapping.get("lat", mapping.get("latitude"))
        lon = mapping.get("lon", mapping.get("longitude"))
    else:
        sequence = _sequence(item)
        if sequence is None or len(sequence) < 2:
            return None
        lon, lat = sequence[0], sequence[1]
    if isinstance(lat, bool) or isinstance(lon, bool):
        return None
    if isinstance(lat, (int, float)) and isinstance(lon, (int, float)):
        return (float(lat), float(lon))
    return None


def _pairs(value: object) -> list[tuple[float, float]]:
    """Read latitude, longitude pairs from a feed geometry.

    Parameters
    ----------
    value : object
        A coordinate list or a GeoJSON geometry object.

    Returns
    -------
    list[tuple[float, float]]
        Pairs in latitude, longitude order.
    """
    mapping = _mapping(value)
    if mapping is not None:
        kind = str(mapping.get("type") or "")
        coords = mapping.get("coordinates")
        ring = _sequence(coords)
        if kind == "Polygon" and ring:
            return _pairs(ring[0])
        if kind == "LineString":
            return _pairs(coords)
        return []
    entries = _sequence(value)
    if entries is None:
        return []
    points: list[tuple[float, float]] = []
    for item in entries:
        point = _point(item)
        if point is not None:
            points.append(point)
    return points


def _number(value: object) -> float | None:
    """Return a float, or None for booleans and other types.

    Parameters
    ----------
    value : object
        Candidate number.

    Returns
    -------
    float | None
        The number, or None.
    """
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    return float(value)


def _text(row: dict[str, object], feed: str) -> str:
    """Raw TAC for one feed row.

    Parameters
    ----------
    row : dict[str, object]
        Feed object.
    feed : str
        Product path that produced the row.

    Returns
    -------
    str
        Stripped text, or an empty string.
    """
    if feed == "taf":
        raw = row.get("rawTAF") or row.get("rawOb") or row.get("raw_text")
    elif feed == "isigmet":
        raw = row.get("rawSigmet") or row.get("rawAirSigmet") or row.get("raw_text")
    elif feed in {"airsigmet", "gairmet"}:
        raw = row.get("rawAirSigmet") or row.get("rawSigmet") or row.get("raw_text")
    else:
        raw = row.get("rawOb") or row.get("raw_text")
    if not isinstance(raw, str):
        return ""
    return raw.strip()


def _product(feed: str, text: str) -> str:
    """Map a feed path to a layer id.

    Parameters
    ----------
    feed : str
        Product path.
    text : str
        Raw report.

    Returns
    -------
    str
        Layer id.
    """
    if feed == "taf":
        return "taf"
    if feed == "gairmet":
        return "gairmet"
    if feed == "airsigmet":
        # The domestic feed mixes convective SIGMETs into the AIRMET path.
        words = set(re.findall(r"[A-Z]+", text.upper()))
        if "SIGMET" in words and "AIRMET" not in words:
            return "sigmet"
        return "airmet"
    if feed == "isigmet":
        return "sigmet"
    return "speci" if text.upper().startswith("SPECI") else "metar"


def _observed_at(value: object) -> datetime | None:
    """Read an observation time from a unix number or an ISO string.

    Parameters
    ----------
    value : object
        Feed time field.

    Returns
    -------
    datetime | None
        Timezone-aware time, or None when the value cannot be read.
    """
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return datetime.fromtimestamp(value, UTC)
    if isinstance(value, str) and value.strip():
        try:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
        if parsed.tzinfo is None:
            return parsed.replace(tzinfo=UTC)
        return parsed
    return None


def _report_from_row(row: dict[str, object]) -> LiveMapReport | None:
    """Build one report, or None when the row is incomplete.

    Parameters
    ----------
    row : dict[str, object]
        One feed object.

    Returns
    -------
    LiveMapReport | None
        A report, or None when a required field is missing.
    """
    feed = str(row.get("_feed") or "metar")
    text = _text(row, feed)
    if not text:
        return None
    observed = _observed_at(
        row.get("obsTime") or row.get("reportTime") or row.get("issueTime") or row.get("validTimeFrom")
    )
    if observed is None:
        return None
    product = _product(feed, text)
    points = _pairs(row.get("coords") or row.get("geom")) if feed in {"airsigmet", "isigmet", "gairmet"} else []
    lat = _number(row.get("lat") if row.get("lat") is not None else row.get("latitude"))
    lon = _number(row.get("lon") if row.get("lon") is not None else row.get("longitude"))
    geometry_kind = "point"
    coordinates: tuple[tuple[float, float], ...] = ()
    if len(points) >= 2:
        geometry_kind = "line" if len(points) == 2 else "polygon"
        coordinates = tuple(points)
        lat = sum(point[0] for point in points) / len(points)
        lon = sum(point[1] for point in points) / len(points)
    if lat is None or lon is None:
        return None
    station = row.get("icaoId") or row.get("station_id") or row.get("icao")
    if geometry_kind == "point" and isinstance(station, str) and len(station.strip()) == 4:
        place_key = station.strip().upper()
    else:
        digest = hashlib.sha256(text.encode()).hexdigest()[:16]
        place_key = f"{product}-{digest}"
    return LiveMapReport(
        place_key=place_key,
        product=product,
        observed_at=observed,
        tac=text,
        latitude=lat,
        longitude=lon,
        geometry_kind=geometry_kind,
        coordinates=coordinates,
    )


def reports_from_feed(rows: list[dict[str, object]]) -> list[LiveMapReport]:
    """Turn feed rows into cache reports. Incomplete rows are dropped.

    Parameters
    ----------
    rows : list[dict[str, object]]
        JSON objects from the aviation weather feed.

    Returns
    -------
    list[LiveMapReport]
        Rows that have a station, time, text, and coordinates.

    Examples
    --------
    >>> row = {"rawOb": "METAR KJFK 031200Z", "icaoId": "KJFK", "lat": 40.6, "lon": -73.8, "obsTime": 1700000000}
    >>> [(report.place_key, report.product) for report in reports_from_feed(rows=[row, {}])]
    [('KJFK', 'metar')]
    """
    reports: list[LiveMapReport] = []
    for row in rows:
        report = _report_from_row(row)
        if report is not None:
            reports.append(report)
    return reports
