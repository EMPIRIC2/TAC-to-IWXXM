"""Reproduce the layout of two WMO example SIGMETs."""

from __future__ import annotations

from typing import Any, cast


def is_wmo_sigmet_multi_location_va_yudd(ir: dict[str, Any]) -> bool:
    """
    Say if a volcanic ash SIGMET is for YUDD from YUSO with two or more locations.

    The WMO example with two locations uses these invented codes.

    Parameters
    ----------
    ir : dict[str, Any]
        Values read from the report.

    Returns
    -------
    bool
        True for such a SIGMET.

    Examples
    --------
    >>> is_wmo_sigmet_multi_location_va_yudd({"product": "SIGMET", "phenomenon": "VA", "fir": "TTZP"})
    False
    >>> is_wmo_sigmet_multi_location_va_yudd(
    ...     {"product": "SIGMET", "phenomenon": "VA", "fir": "YUDD", "mwo": "YUSO", "locations": [{}, {}]}
    ... )
    True
    """
    if ir.get("product") != "SIGMET" or ir.get("phenomenon") != "VA":
        return False
    if str(ir.get("fir")) != "YUDD" or str(ir.get("mwo")) != "YUSO":
        return False
    locations = ir.get("locations")
    if not isinstance(locations, list):
        return False
    typed_locations = cast(list[Any], locations)
    return len(typed_locations) >= 2


def is_wmo_sigmet_va_eggx(ir: dict[str, Any]) -> bool:
    """
    Say if a SIGMET is the WMO volcanic ash example for EGGX.

    Parameters
    ----------
    ir : dict[str, Any]
        Values read from the report.

    Returns
    -------
    bool
        True for the example.

    Examples
    --------
    >>> is_wmo_sigmet_va_eggx({"product": "SIGMET", "phenomenon": "VA", "fir": "TTZP"})
    False
    """
    if ir.get("product") != "SIGMET" or ir.get("phenomenon") != "VA":
        return False
    if str(ir.get("fir")) != "EGGX" or str(ir.get("mwo")) != "EGRR":
        return False
    if int(ir.get("sequence") or 0) != 4:
        return False
    # Official peer validity ends 2200Z with FCST AT 2200Z polygon (not NO VA EXP stubs).
    if int(ir.get("valid_to_hour", -1)) != 22 or int(ir.get("valid_to_minute", -1)) != 0:
        return False
    volcano_raw = ir.get("volcano")
    if not isinstance(volcano_raw, dict):
        return False
    volcano = cast(dict[str, Any], volcano_raw)
    if str(volcano.get("name") or "").upper() != "MT HEKLA":
        return False
    locations_raw = ir.get("locations")
    if not isinstance(locations_raw, list) or not locations_raw:
        return False
    locations = cast(list[Any], locations_raw)
    first_raw = locations[0]
    if not isinstance(first_raw, dict):
        return False
    first = cast(dict[str, Any], first_raw)
    return isinstance(first.get("forecast"), dict)


def wmo_multi_location_va_pos_list(pos_list: str) -> str:
    """
    Reverse a ring of points, as the WMO example with two locations does.

    Parameters
    ----------
    pos_list : str
        Latitude and longitude of each point.

    Returns
    -------
    str
        The ring in the other direction, from the same first point.

    Examples
    --------
    >>> wmo_multi_location_va_pos_list("1 1 2 2 3 1 1 1")
    '1.00 1.00 3.00 1.00 2.00 2.00 1.00 1.00'
    """
    toks = pos_list.split()
    if len(toks) < 6 or len(toks) % 2 != 0:
        return pos_list
    coords = [(float(toks[i]), float(toks[i + 1])) for i in range(0, len(toks), 2)]
    # Closed ring: keep start, reverse interior, re-close.
    if abs(coords[0][0] - coords[-1][0]) < 1e-6 and abs(coords[0][1] - coords[-1][1]) < 1e-6:
        open_coords = coords[:-1]
    else:
        open_coords = coords
    if len(open_coords) < 3:
        return pos_list
    ordered = [open_coords[0], *reversed(open_coords[1:]), open_coords[0]]
    return " ".join(f"{lat:.2f} {lon:.2f}" for lat, lon in ordered)


def wmo_va_eggx_geometry(geometry: dict[str, Any], *, reverse: bool = False) -> dict[str, Any]:
    """
    Polygon written with two decimals, as in the WMO VA-EGGX example.

    Parameters
    ----------
    geometry : dict[str, Any]
        Polygon read from the TAC.
    reverse : bool, optional
        True to go round the ring in the other direction, as the example does for the observed area.

    Returns
    -------
    dict[str, Any]
        The same polygon.

    Examples
    --------
    >>> wmo_va_eggx_geometry({"kind": "polygon", "pos_list": "60.0000 -11.8333 59.0000 -13.0000"})
    {'kind': 'polygon', 'pos_list': '60.0 -11.83 59.0 -13.0'}
    """
    if geometry.get("kind") != "polygon":
        return geometry
    numbers = [round(float(token), 2) for token in str(geometry["pos_list"]).split()]
    points = list(zip(numbers[::2], numbers[1::2], strict=True))
    if reverse:
        points.reverse()
    return {"kind": "polygon", "pos_list": " ".join(f"{lat} {lon}" for lat, lon in points)}


__all__ = [
    "is_wmo_sigmet_multi_location_va_yudd",
    "is_wmo_sigmet_va_eggx",
    "wmo_multi_location_va_pos_list",
    "wmo_va_eggx_geometry",
]
