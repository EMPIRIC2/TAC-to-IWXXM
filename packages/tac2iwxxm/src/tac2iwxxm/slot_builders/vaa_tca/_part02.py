"""Split part body (exec'd into package namespace)."""

from __future__ import annotations


def _surface_wind(value: str) -> dict[str, Any]:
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
    text = _clean(value).upper()
    match = _WIND.fullmatch(text)
    if match:
        return {f"max_wind_{match.group('unit').lower()}": int(match.group("spd"))}
    if _SOLIDUS_WIND.fullmatch(text):
        return {"max_wind_nil_reason": "nothingOfOperationalSignificance"}
    reason = _nil_reason(text)
    return {"max_wind_nil_reason": reason} if reason else {}


def _read_cyclone_forecasts(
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
        text = _clean(raw).upper()
        match = re.fullmatch(r"FCST (PSN|MAX WIND) \+(\d+) HR", label)
        slots: dict[str, Any] = {}
        if match and match.group(1) == "MAX WIND":
            slots = _surface_wind(text)
        elif match:
            day_time = _DAY_HHMM.match(text)
            time_iso = _day_hhmm_to_iso(day_time.group(0), issue_iso=issue_iso) if day_time else None
            body = text[day_time.end() :].strip() if day_time and time_iso else text
            psn = _latlon(body, ndigits=None) if _PSN.fullmatch(body) else None
            reason = "inapplicable" if _SOLIDUS_PSN.fullmatch(body) else _nil_reason(body)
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


def parse_tca(tac: str, *, product: str = "TCA") -> dict[str, Any]:
    """
    Parse a Tropical Cyclone Advisory TAC into IR.

    Parameters
    ----------
    tac : str
        TCA TAC text.

    product : str, optional
        Expected ``TCA``.

    Returns
    -------
    dict[str, Any]
        A Tropical Cyclone Advisory TAC into IR.
    """
    if product.upper() != "TCA":
        raise ValueError(f"product mismatch: expected TCA, found {product}")

    text = tac.strip()
    if "TC ADVISORY" not in text.upper():
        raise ValueError("unable to parse TCA: missing TC ADVISORY header")

    unread: list[dict[str, str]] = []
    fields = _fields(text, known=_TCA_LABELS, unread=unread)
    dtg = fields.get("DTG")
    issue = _parse_dtg(dtg or "") if dtg else None
    if issue is None:
        raise ValueError("unable to parse TCA DTG")
    _check_status(fields, unread)

    obs = fields.get("OBS PSN", "")
    psn = _latlon(obs, ndigits=None)
    obs_time = _day_hhmm_to_iso(obs, issue_iso=issue)
    if "OBS PSN" in fields and (psn is None or obs_time is None):
        unread.append({"label": "OBS PSN", "text": _clean(obs)})
    elif left_psn := _left_over(obs, _DAY_HHMM, _PSN):
        unread.append({"label": "OBS PSN", "text": left_psn})
    max_wind = _surface_wind(fields.get("MAX WIND", ""))
    if "MAX WIND" in fields and not {"max_wind_mps", "max_wind_kt"} & max_wind.keys():
        unread.append({"label": "MAX WIND", "text": _clean(fields["MAX WIND"])})
    pressure = _clean(fields.get("C", "")).upper()
    pressure_m = _PRESSURE.search(pressure)
    left_pressure = _left_over(pressure, _PRESSURE)
    if "C" in fields and (left_pressure or pressure_m is None):
        unread.append({"label": "C", "text": left_pressure})

    cb_raw = _clean(fields.get("CB", ""))
    cb: dict[str, Any] | None = None
    if _nil_reason(cb_raw):
        cb = {"nil": True}
    else:
        cb_m = _CB_WI.search(cb_raw)
        if "CB" in fields and (cb_m is None or cb_m.group(0) != cb_raw):
            unread.append({"label": "CB", "text": cb_raw})
        if cb_m:
            cb = {
                "radius_nm": int(cb_m.group("rad")),
                "upper_fl": int(cb_m.group("fl")) if cb_m.group("fl") else None,
                "top_side": (cb_m.group("side") or "").upper(),
            }

    mov_raw = _clean(fields.get("MOV", ""))
    movement: dict[str, Any] | None = None
    mov_m = _MOV_TCA.fullmatch(mov_raw)
    if mov_m:
        uom_raw = (mov_m.group("uom") or "KMH").upper().replace("/", "")
        if uom_raw in {"KMH", "KMHR"}:
            speed_uom = "km/h"
        elif uom_raw == "KT":
            speed_uom = "[kn_i]"
        else:
            speed_uom = "m/s"
        movement = {
            "status": "MOVING",
            "direction_deg": _DIR_DEG[mov_m.group("dir").upper()],
            "speed": int(mov_m.group("spd")),
            "speed_uom": speed_uom,
        }
    elif _STNR.search(mov_raw):
        movement = {"status": "STATIONARY"}
        if left_mov := _left_over(mov_raw, _STNR):
            unread.append({"label": "MOV", "text": left_mov})
    elif "MOV" in fields:
        unread.append({"label": "MOV", "text": mov_raw})

    intst_raw = _clean(fields.get("INTST CHANGE", "")).upper()
    intensity_change = _INTST_MAP.get(intst_raw)
    if "INTST CHANGE" in fields and intensity_change is None:
        unread.append({"label": "INTST CHANGE", "text": intst_raw})

    forecasts = _read_cyclone_forecasts(fields, issue_iso=issue, unread=unread)

    remarks = " ".join(fields.get("RMK", "").split())
    remarks_nil = not remarks or remarks.upper() == "NIL"

    nxt_label = "NXT MSG" if "NXT MSG" in fields else "NXT ADVISORY"
    next_adv = _next_advisory(fields[nxt_label], issue_iso=issue) if nxt_label in fields else {"read": True}
    if not next_adv["read"]:
        unread.append({"label": nxt_label, "text": _clean(fields[nxt_label])})

    # The schema needs an intensity change from its own list. With another word the
    # file holds the TAC only; a line that cannot be read stays the first problem.
    if intst_raw and [line["label"] for line in unread] == ["INTST CHANGE"]:
        raise ValueError(f'TCA intensity change "{intst_raw}" is not INTSF, WKN or NC, so the IWXXM holds the TAC only')

    return {
        "ir_version": 1,
        "product": "TCA",
        "issue_time": issue,
        "tcac": fields.get("TCAC", "UNKNOWN"),
        "tc_name": fields.get("TC", "UNKNOWN"),
        "advisory_number": fields.get("ADVISORY NR", ""),
        "observation_time": obs_time,
        "lat": psn[0] if psn else None,
        "lon": psn[1] if psn else None,
        "cb": cb,
        "movement": movement,
        "intensity_change": intensity_change,
        "max_wind_mps": max_wind.get("max_wind_mps"),
        "max_wind_kt": max_wind.get("max_wind_kt"),
        "central_pressure_hpa": int(pressure_m.group(1)) if pressure_m else None,
        "forecasts": forecasts,
        "remarks": "" if remarks_nil else remarks,
        "remarks_nil": remarks_nil,
        "next_advisory_time": next_adv.get("time"),
        "next_advisory_before": next_adv.get("before", False),
        "next_advisory_nil": next_adv.get("nil_reason") == "inapplicable",
        "next_advisory_nil_reason": next_adv.get("nil_reason"),
        "unread_lines": unread,
        "movement_raw": mov_raw,
        "iwxxm_root": "TropicalCycloneAdvisory",
        "raw": text,
    }
