"""Calculated METAR fields (labelled observed vs calculated)."""

from __future__ import annotations

import math
from typing import Any, cast


def _num(value: object) -> float | None:
    """
    Internal helper ``_num``.

    ``_num``.

    Parameters
    ----------
    value : object
        Argument ``value``.

    Returns
    -------
    object
        Return value.
    """
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    try:
        return float(str(value))
    except ValueError:
        return None


def relative_humidity_pct(temp_c: float, dewp_c: float) -> float | None:
    """
    Magnus approximation.

    Parameters
    ----------
    temp_c : object
        Argument ``temp_c``.
    dewp_c : object
        Argument ``dewp_c``.

    Returns
    -------
    object
        Return value.

    Returns
    -------
    object
        Return value.
    """
    try:
        a = 17.625 * temp_c / (243.04 + temp_c)
        b = 17.625 * dewp_c / (243.04 + dewp_c)
        return min(100.0, max(0.0, 100.0 * math.exp(a - b)))
    except (ZeroDivisionError, OverflowError):
        return None


def pressure_altitude_ft(elevation_ft: float, altim_in_hg: float) -> float | None:
    """
    Standard atmosphere pressure altitude.

    Parameters
    ----------
    elevation_ft : object
        Argument ``elevation_ft``.
    altim_in_hg : object
        Argument ``altim_in_hg``.

    Returns
    -------
    object
        Return value.

    Returns
    -------
    object
        Return value.
    """
    try:
        return elevation_ft + (29.92 - altim_in_hg) * 1000.0
    except (TypeError, ValueError):
        return None


def density_altitude_ft(pressure_alt_ft: float, temp_c: float) -> float | None:
    """
    Approximate density altitude from pressure altitude and OAT.

    Parameters
    ----------
    pressure_alt_ft : object
        Argument ``pressure_alt_ft``.
    temp_c : object
        Argument ``temp_c``.

    Returns
    -------
    object
        Return value.

    Returns
    -------
    object
        Return value.
    """
    isa_c = 15.0 - (pressure_alt_ft / 1000.0) * 1.98
    return pressure_alt_ft + 120.0 * (temp_c - isa_c)


def lowest_cloud_base_ft(metar: dict[str, Any]) -> float | None:
    """
    Public helper ``lowest_cloud_base_ft``.

    Parameters
    ----------
    metar : object
        Argument ``metar``.

    Returns
    -------
    object
        Return value.

    Returns
    -------
    object
        Return value.
    """
    clouds = metar.get("clouds")
    if not isinstance(clouds, list):
        return None
    bases: list[float] = []
    for layer_obj in cast(list[object], clouds):
        if not isinstance(layer_obj, dict):
            continue
        layer = cast(dict[str, Any], layer_obj)
        base = _num(layer.get("base"))
        if base is not None:
            bases.append(base)
    return min(bases) if bases else None


def wind_components_kt(wind_dir_deg: float, wind_speed_kt: float, runway_heading_deg: float) -> tuple[float, float]:
    """
    Headwind (+) and crosswind (absolute) in knots.

    Parameters
    ----------
    wind_dir_deg : object
        Argument ``wind_dir_deg``.
    wind_speed_kt : object
        Argument ``wind_speed_kt``.
    runway_heading_deg : object
        Argument ``runway_heading_deg``.

    Returns
    -------
    object
        Return value.

    Returns
    -------
    object
        Return value.
    """
    angle = math.radians(wind_dir_deg - runway_heading_deg)
    head = wind_speed_kt * math.sin(angle)
    cross = abs(wind_speed_kt * math.cos(angle))
    return head, cross


def derived_from_awc_json(metar: dict[str, Any], *, elevation_m: float | None) -> dict[str, dict[str, object]]:
    """
    Build observed/calculated value map for API responses.

    Parameters
    ----------
    metar : object
        Argument ``metar``.
    elevation_m : object
        Argument ``elevation_m``.

    Returns
    -------
    object
        Return value.

    Returns
    -------
    object
        Return value.
    """
    out: dict[str, dict[str, object]] = {}
    flt = metar.get("fltCat")
    if isinstance(flt, str) and flt.strip():
        out["flight_category"] = {"value": flt.strip().upper(), "source": "observed"}

    temp_c = _num(metar.get("temp"))
    dewp_c = _num(metar.get("dewp"))
    if temp_c is not None and dewp_c is not None:
        rh = relative_humidity_pct(temp_c, dewp_c)
        if rh is not None:
            out["relative_humidity_pct"] = {"value": round(rh, 1), "source": "calculated"}

    elev_m = _num(metar.get("elev")) if metar.get("elev") is not None else elevation_m
    altim = _num(metar.get("altim"))
    if elev_m is not None and altim is not None:
        elev_ft = elev_m * 3.28084
        pa = pressure_altitude_ft(elev_ft, altim)
        if pa is not None:
            out["pressure_altitude_ft"] = {"value": round(pa), "source": "calculated"}
            if temp_c is not None:
                da = density_altitude_ft(pa, temp_c)
                if da is not None:
                    out["density_altitude_ft"] = {"value": round(da), "source": "calculated"}

    base = lowest_cloud_base_ft(metar)
    if base is not None:
        out["cloud_base_ft_agl"] = {"value": round(base), "source": "observed"}

    wdir = _num(metar.get("wdir"))
    wspd = _num(metar.get("wspd"))
    if wdir is not None and wspd is not None:
        out["wind"] = {"value": {"direction_deg": wdir, "speed_kt": wspd}, "source": "observed"}

    return out
