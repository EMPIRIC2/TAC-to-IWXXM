"""Read the observed ash and each forecast of it."""

from __future__ import annotations

import re
from datetime import datetime, timedelta
from typing import Any

from tac2iwxxm.slot_builders.vaa_tca.ash_clouds import layer_winds, read_ash_clouds
from tac2iwxxm.slot_builders.vaa_tca.fields import clean_text, left_over, nil_reason
from tac2iwxxm.slot_builders.vaa_tca.patterns import DAY_HHMM
from tac2iwxxm.slot_builders.vaa_tca.times import day_hhmm_to_iso, iso_time

_FCST_STATUS = {
    "NO VA EXP": "NO_VOLCANIC_ASH_EXPECTED",
    "NOT AVBL": "NOT_AVAILABLE",
    "NOT AVAILABLE": "NOT_AVAILABLE",
    "NOT PROVIDED": "NOT_PROVIDED",
}


_NOT_IDENTIFIABLE = re.compile(
    r"^VA\s+NOT\s+IDENTIFIABLE(?:\s+(?:FM|FROM|ON)\s+(?:SATELLITE|STLT|SAT)(?:\s+(?:DATA|IMAGERY))?)?\b",
)


def read_observation(fields: dict[str, str], *, issue_iso: str, unread: list[dict[str, str]]) -> dict[str, Any]:
    """
    Read the observed (``OBS VA``) or estimated (``EST VA``) ash.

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
    dict[str, Any]
        The ``observation_*`` slots.
    """
    kind = "EST" if "EST VA DTG" in fields or "EST VA CLD" in fields else "OBS"
    raw_time = fields.get(f"{kind} VA DTG", "")
    time_iso = day_hhmm_to_iso(raw_time, issue_iso=issue_iso)
    if f"{kind} VA DTG" in fields and not nil_reason(raw_time):
        left_time = left_over(raw_time, DAY_HHMM) if time_iso else clean_text(raw_time)
        if left_time or time_iso is None:
            unread.append({"label": f"{kind} VA DTG", "text": left_time})
    text = clean_text(fields.get(f"{kind} VA CLD", "")).upper()
    clouds: list[dict[str, Any]] = []
    winds: list[dict[str, Any]] = []
    left = ""
    status: str | None = None
    not_identifiable = _NOT_IDENTIFIABLE.match(text)
    if not_identifiable:
        status = "NOT_IDENTIFIABLE"
        winds, left = layer_winds(text[not_identifiable.end() :])
    elif text in {"NOT AVBL", "NOT AVAILABLE", "NOT PROVIDED"}:
        status = _FCST_STATUS[text]
    else:
        clouds, left = read_ash_clouds(text)
        status = "PROVIDED" if clouds else None
    if left or (status is None and f"{kind} VA CLD" in fields):
        unread.append({"label": f"{kind} VA CLD", "text": left})
    if kind == "EST":
        # A report has one of the two. Say so when both are there.
        unread.extend(
            {"label": key, "text": clean_text(fields[key])} for key in ("OBS VA DTG", "OBS VA CLD") if key in fields
        )
    return {
        "observation_time": time_iso,
        "observation_estimated": kind == "EST",
        "observation_status": status,
        "observation_clouds": clouds,
        "observation_winds": winds,
    }


def read_ash_forecasts(
    fields: dict[str, str],
    *,
    issue_iso: str,
    observed_iso: str | None,
    unread: list[dict[str, str]],
) -> list[dict[str, Any]]:
    """
    Read every ``FCST VA CLD`` line.

    Parameters
    ----------
    fields : dict[str, str]
        Labelled lines.

    issue_iso : str
        Advisory issue time.

    observed_iso : str | None
        Observation time. A forecast line without its own time is that many
        hours after it, as in the WMO example ``FVFE01RJTD-1720``.

    unread : list[dict[str, str]]
        Collects text that was left out.

    Returns
    -------
    list[dict[str, Any]]
        One entry for each forecast that was read.
    """
    forecasts: list[dict[str, Any]] = []
    for label, raw in fields.items():
        if not label.startswith("FCST "):
            continue
        parts = clean_text(raw).upper()
        hours_m = re.search(r"\+(\d+) HR$", label)
        hours = int(hours_m.group(1)) if hours_m else None
        time_iso = None
        day_time = DAY_HHMM.match(parts)
        if day_time:
            time_iso = day_hhmm_to_iso(day_time.group(0), issue_iso=issue_iso)
        elif hours is not None and observed_iso is not None:
            time_iso = iso_time(datetime.fromisoformat(observed_iso) + timedelta(hours=hours))
        body = parts[day_time.end() :].strip() if day_time and time_iso else parts
        status = _FCST_STATUS.get(body)
        clouds: list[dict[str, Any]] = []
        if status is None:
            clouds, left = read_ash_clouds(body, motion=False)
            if not clouds:
                unread.append({"label": label, "text": parts})
                continue
            if left:
                unread.append({"label": label, "text": left})
            if time_iso is None:
                # An ash cloud with no time: the hours have no place in the IWXXM.
                unread.append({"label": label, "text": f"+{hours} HR" if hours is not None else ""})
        forecasts.append({"hours": hours, "time": time_iso, "status": status or "PROVIDED", "clouds": clouds})
    return forecasts


__all__ = ["read_ash_forecasts", "read_observation"]
