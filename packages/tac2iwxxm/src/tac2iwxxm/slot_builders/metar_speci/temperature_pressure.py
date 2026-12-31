"""Read the temperatures, the pressure and the state of the sea."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.slot_builders.metar_speci.units import celsius, inhg_to_hpa
from tac2iwxxm.unread_text import TacReader

_TEMPERATURE = re.compile(r"(?<![\w/])(?:(?P<temp>M?\d{2})/(?P<dew>M?\d{2}|//)?|///(?P<dew_only>M?\d{2}|//))(?![\w/])")
_ALT_INHG = re.compile(r"(?<![\w/])A(?P<alt>\d{4})(?![\w/])")
_QNH_HPA = re.compile(r"(?<![\w/])Q(?P<qnh>\d{3,4})(?![\w/])")
_QNH_NOT_OBS = re.compile(r"(?<![\w/])[AQ]////(?![\w/])")
_SEA = re.compile(r"(?<![\w/])W(?P<temp>M?\d{2}|//)/(?:S(?P<state>\d|/)|H(?P<height>\d{1,3}|///))(?![\w/])")


def read_temperatures(reader: TacReader, ir: dict[str, Any]) -> None:
    """
    Read the air temperature and the dewpoint. One of them can be missing.

    Parameters
    ----------
    reader : TacReader
        Text of the observation.
    ir : dict[str, Any]
        Observation that receives the temperatures.
    """
    group = reader.take(_TEMPERATURE)
    if group is None:
        ir["temp_missing"] = ir["dewpoint_missing"] = True
        return
    air = group.group("temp") or "//"
    for name, token in (("temp", air), ("dewpoint", group.group("dew") or group.group("dew_only"))):
        if token is None:
            ir[f"{name}_missing"] = True
        elif token == "//":
            ir[f"{name}_not_observable"] = True
        else:
            ir[f"{name}_c"] = celsius(token)


def read_pressure(reader: TacReader, ir: dict[str, Any], *, remarks: str) -> None:
    """
    Read the QNH.

    Parameters
    ----------
    reader : TacReader
        Text of the observation.
    ir : dict[str, Any]
        Observation that receives the pressure.
    remarks : str
        Text of the remarks. Some stations report ``A`` before them and ``Q`` in them (#1412).
    """
    if reader.take(_QNH_NOT_OBS) is not None:
        ir["qnh_not_observable"] = True
        return
    qnh = reader.take(_QNH_HPA) or _QNH_HPA.search(remarks)
    if qnh is not None:
        # #1412: a reported Q group is already hectopascals, so an A group with it stays unread.
        ir["qnh_hpa"] = float(qnh.group("qnh"))
        return
    inches = reader.take(_ALT_INHG)
    if inches is None:
        ir["qnh_missing"] = True
    else:
        ir["qnh_hpa"] = inhg_to_hpa(inches.group("alt"))


def read_sea(reader: TacReader, ir: dict[str, Any]) -> None:
    """
    Read the sea temperature with the state of the sea or the wave height.

    Parameters
    ----------
    reader : TacReader
        Text of the observation.
    ir : dict[str, Any]
        Observation. A value of ``None`` was not observed.
    """
    group = reader.take(_SEA)
    if group is None:
        return
    sea: dict[str, Any] = {"temp_c": None if group.group("temp") == "//" else celsius(group.group("temp"))}
    if group.group("state"):
        sea["state"] = None if group.group("state") == "/" else group.group("state")
    else:
        sea["wave_height_m"] = None if group.group("height") == "///" else int(group.group("height")) / 10.0
    ir["sea"] = sea


__all__ = ["read_pressure", "read_sea", "read_temperatures"]
