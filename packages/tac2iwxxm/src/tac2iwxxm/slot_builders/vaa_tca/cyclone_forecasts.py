"""Read the winds and the forecasts of a tropical cyclone."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.slot_builders.vaa_tca.fields import clean_text, nil_reason
from tac2iwxxm.slot_builders.vaa_tca.patterns import DAY_HHMM, PSN
from tac2iwxxm.slot_builders.vaa_tca.positions import read_lat_lon
from tac2iwxxm.slot_builders.vaa_tca.times import day_hhmm_to_iso

_WIND = re.compile(r"(?P<spd>\d+)\s*(?P<unit>MPS|KT)")


# WMO KNHC example: a dissipated cyclone has solidi for the forecast position and wind.
_SOLIDUS_PSN = re.compile(r"[NS]/+\s+[EW]/+")


_SOLIDUS_WIND = re.compile(r"/+\s*(?:KT|MPS)")


def surface_wind(value: str) -> dict[str, Any]:
    """
    Read a maximum surface wind, keeping the unit of the TAC.

    Parameters
    ----------
    value : str
        ``MAX WIND`` or ``FCST MAX WIND`` value.

    Returns
    -------
    dict[str, Any]
        ``max_wind_mps`` or ``max_wind_kt``, or ``max_wind_nil_reason`` when the
        TAC says there is no value, or an empty dict when it cannot be read.
    """
    text = clean_text(value).upper()
    match = _WIND.fullmatch(text)
    if match:
        return {f"max_wind_{match.group('unit').lower()}": int(match.group("spd"))}
    if _SOLIDUS_WIND.fullmatch(text):
        return {"max_wind_nil_reason": "nothingOfOperationalSignificance"}
    reason = nil_reason(text)
    return {"max_wind_nil_reason": reason} if reason else {}


def read_cyclone_forecasts(
    fields: dict[str, str], *, issue_iso: str, unread: list[dict[str, str]]
) -> list[dict[str, Any]]:
    """
    Read the ``FCST PSN`` and ``FCST MAX WIND`` lines, one forecast for each hour.

    Parameters
    ----------
    fields : dict[str, str]
        Labelled lines.

    issue_iso : str
        Advisory issue time.

    unread : list[dict[str, str]]
        Collects text that was left out.

    Returns
    -------
    list[dict[str, Any]]
        Forecasts in TAC order.
    """
    by_hour: dict[int, dict[str, Any]] = {}
    for label, raw in fields.items():
        if not label.startswith("FCST "):
            continue
        text = clean_text(raw).upper()
        match = re.fullmatch(r"FCST (PSN|MAX WIND) \+(\d+) HR", label)
        slots: dict[str, Any] = {}
        if match and match.group(1) == "MAX WIND":
            slots = surface_wind(text)
        elif match:
            day_time = DAY_HHMM.match(text)
            time_iso = day_hhmm_to_iso(day_time.group(0), issue_iso=issue_iso) if day_time else None
            body = text[day_time.end() :].strip() if day_time and time_iso else text
            psn = read_lat_lon(body, ndigits=None) if PSN.fullmatch(body) else None
            reason = "inapplicable" if _SOLIDUS_PSN.fullmatch(body) else nil_reason(body)
            if psn:
                slots = {"time": time_iso, "lat": psn[0], "lon": psn[1]}
            elif reason:
                slots = {"time": time_iso, "position_nil_reason": reason}
        if match and slots:
            by_hour.setdefault(int(match.group(2)), {}).update(slots)
        else:
            unread.append({"label": label, "text": text})
    for hours, slots in by_hour.items():
        if not slots.get("time") and {"lat", "max_wind_mps", "max_wind_kt"} & slots.keys():
            # A forecast value with no time: the hours have no place in the IWXXM.
            unread.append({"label": f"FCST PSN +{hours} HR", "text": f"+{hours} HR"})
    return [
        {
            "hours": hours,
            "time": slots.get("time"),
            "lat": slots.get("lat"),
            "lon": slots.get("lon"),
            "position_nil_reason": slots.get("position_nil_reason"),
            "max_wind_mps": slots.get("max_wind_mps"),
            "max_wind_kt": slots.get("max_wind_kt"),
            "max_wind_nil_reason": slots.get("max_wind_nil_reason"),
        }
        for hours, slots in by_hour.items()
    ]


__all__ = ["read_cyclone_forecasts", "surface_wind"]
