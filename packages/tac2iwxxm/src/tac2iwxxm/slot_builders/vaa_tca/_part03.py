"""Split part body (exec'd into package namespace)."""

from __future__ import annotations


def _left_over(value: str, *read: re.Pattern[str]) -> str:
    """
    Return the text of a value that the given patterns do not cover.

    Parameters
    ----------
    value : str
        Field value.

    *read : re.Pattern[str]
        Patterns for the parts that were read, each used once.

    Returns
    -------
    str
        Text left out, empty when all was read.
    """
    text = _clean(value)
    for pattern in read:
        text = pattern.sub(" ", text, count=1)
    return " ".join(text.split())


def _nil_reason(value: str) -> str | None:
    """
    Return the WMO nil reason for a value the TAC says it does not have.

    Parameters
    ----------
    value : str
        Field value.

    Returns
    -------
    str | None
        ``unknown`` or ``missing``, or ``None`` when the value is not such a phrase.
    """
    return _NIL_REASON.get(_clean(value).upper())


def _next_advisory(value: str, *, issue_iso: str) -> dict[str, Any]:
    """
    Read ``NXT ADVISORY`` or ``NXT MSG``.

    Parameters
    ----------
    value : str
        Field value.
    issue_iso : str
        Issue time. A time with no year and month is dated from it.

    Returns
    -------
    dict[str, Any]
        ``time``, ``nil_reason``, ``before`` (the time is a latest time) and
        ``read`` (``False`` when some text was left out).
    """
    text = _clean(value).upper()
    match = _NEXT_TIME.fullmatch(text)
    if match:
        dtg = "".join(match.group("dtg").split())
        return {
            "time": _parse_dtg(dtg) if _DTG_SHORT.match(dtg) else _day_hhmm_to_iso(dtg, issue_iso=issue_iso),
            "nil_reason": None,
            "before": bool(match.group("before")),
            "read": True,
        }
    if _NO_NEXT.search(text):
        return {"time": None, "nil_reason": "inapplicable", "before": False, "read": True}
    time = _parse_dtg(text)
    reason = None if time else "missing"
    return {"time": time, "nil_reason": reason, "before": False, "read": _nil_reason(text) is not None}


def _layer_winds(text: str) -> tuple[list[dict[str, Any]], str]:
    """
    Read the winds given when ash is not identifiable from satellite data.

    Parameters
    ----------
    text : str
        Text after ``VA NOT IDENTIFIABLE FM SATELLITE DATA``.

    Returns
    -------
    tuple[list[dict[str, Any]], str]
        One entry for each layer, and the text left out.
    """
    winds: list[dict[str, Any]] = []
    for m in _LAYER_WIND.finditer(text):
        upper_fl = int(m.group("top") or m.group("hi") or m.group("lo"))
        winds.append(
            {
                "lower_fl": None if m.group("top") else int(m.group("lo")),
                "upper_fl": upper_fl,
                "direction_deg": None if m.group("vrb") else int(m.group("dir")),
                "speed": int(m.group("spd")),
                "speed_uom": "[kn_i]" if m.group("unit") == "KT" else "m/s",
            }
        )
    return winds, " ".join(_LAYER_WIND.sub(" ", text).split())


def _read_observation(fields: dict[str, str], *, issue_iso: str, unread: list[dict[str, str]]) -> dict[str, Any]:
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
    time_iso = _day_hhmm_to_iso(raw_time, issue_iso=issue_iso)
    if f"{kind} VA DTG" in fields and not _nil_reason(raw_time):
        left_time = _left_over(raw_time, _DAY_HHMM) if time_iso else _clean(raw_time)
        if left_time or time_iso is None:
            unread.append({"label": f"{kind} VA DTG", "text": left_time})
    text = _clean(fields.get(f"{kind} VA CLD", "")).upper()
    clouds: list[dict[str, Any]] = []
    winds: list[dict[str, Any]] = []
    left = ""
    status: str | None = None
    not_identifiable = _NOT_IDENTIFIABLE.match(text)
    if not_identifiable:
        status = "NOT_IDENTIFIABLE"
        winds, left = _layer_winds(text[not_identifiable.end() :])
    elif text in {"NOT AVBL", "NOT AVAILABLE", "NOT PROVIDED"}:
        status = _FCST_STATUS[text]
    else:
        clouds, left = _read_ash_clouds(text)
        status = "PROVIDED" if clouds else None
    if left or (status is None and f"{kind} VA CLD" in fields):
        unread.append({"label": f"{kind} VA CLD", "text": left})
    if kind == "EST":
        # A report has one of the two. Say so when both are there.
        unread.extend(
            {"label": key, "text": _clean(fields[key])} for key in ("OBS VA DTG", "OBS VA CLD") if key in fields
        )
    return {
        "observation_time": time_iso,
        "observation_estimated": kind == "EST",
        "observation_status": status,
        "observation_clouds": clouds,
        "observation_winds": winds,
    }


def _read_ash_forecasts(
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
        parts = _clean(raw).upper()
        hours_m = re.search(r"\+(\d+) HR$", label)
        hours = int(hours_m.group(1)) if hours_m else None
        time_iso = None
        day_time = _DAY_HHMM.match(parts)
        if day_time:
            time_iso = _day_hhmm_to_iso(day_time.group(0), issue_iso=issue_iso)
        elif hours is not None and observed_iso is not None:
            time_iso = _iso(datetime.fromisoformat(observed_iso) + timedelta(hours=hours))
        body = parts[day_time.end() :].strip() if day_time and time_iso else parts
        status = _FCST_STATUS.get(body)
        clouds: list[dict[str, Any]] = []
        if status is None:
            clouds, left = _read_ash_clouds(body, motion=False)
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


def _parse_eruption(details: str) -> tuple[str | None, str]:
    """
    Internal helper ``_parse_eruption``.

    Parameters
    ----------
    details : str
        Argument ``details``.

    Returns
    -------
    tuple[str | None, str]
        Return value.
    """
    text = " ".join(details.split())
    m = _ERUPTION_AT.search(text)
    if not m:
        return None, text
    return _parse_dtg(m.group("dtg")), m.group("rest").strip()


def _check_status(fields: dict[str, str], unread: list[dict[str, str]]) -> None:
    """
    Report a ``STATUS`` line that is neither a test nor an exercise.

    ``convert`` sets ``permissibleUsage`` from ``TEST`` and ``EXER``.

    Parameters
    ----------
    fields : dict[str, str]
        Labelled lines.

    unread : list[dict[str, str]]
        Collects text that was left out.
    """
    status = _clean(fields.get("STATUS", "TEST")).upper()
    if status not in {"TEST", "EXER", "EXERCISE"}:
        unread.append({"label": "STATUS", "text": status})


def parse_vaa(tac: str, *, product: str = "VAA") -> dict[str, Any]:
    """
    Parse a Volcanic Ash Advisory TAC into IR.

    Parameters
    ----------
    tac : str
        VAA TAC text.

    product : str, optional
        Expected ``VAA``.

    Returns
    -------
    dict[str, Any]
        A Volcanic Ash Advisory TAC into IR.
    """
    if product.upper() != "VAA":
        raise ValueError(f"product mismatch: expected VAA, found {product}")

    text = tac.strip()
    if "VA ADVISORY" not in text.upper():
        raise ValueError("unable to parse VAA: missing VA ADVISORY header")

    unread: list[dict[str, str]] = []
    fields = _fields(text, known=_VAA_LABELS, unread=unread)
    dtg = fields.get("DTG")
    issue = _parse_dtg(dtg or "") if dtg else None
    if issue is None:
        raise ValueError("unable to parse VAA DTG")
    _check_status(fields, unread)

    psn = _latlon(fields.get("PSN", ""))
    psn_nil = None
    if psn is None and "PSN" in fields:
        psn_nil = _nil_reason(fields["PSN"])
        if psn_nil is None:
            psn_nil = "missing"
            unread.append({"label": "PSN", "text": _clean(fields["PSN"])})
    elif psn and (left_psn := _left_over(fields["PSN"], _PSN)):
        unread.append({"label": "PSN", "text": left_psn})

    # SOURCE ELEV is the 2025 template name; earlier templates write SUMMIT ELEV.
    elev_label = "SOURCE ELEV" if "SOURCE ELEV" in fields else "SUMMIT ELEV"
    elev = _clean(fields.get(elev_label, "")).upper()
    elev_match = _ELEVATION.fullmatch(elev)
    elev_value = int(elev_match.group("value")) if elev_match else None
    elev_unit = elev_match.group("unit") if elev_match else None
    elev_nil = None
    if elev_match is None and elev_label in fields:
        elev_nil = _nil_reason(elev)
        if elev_nil is None:
            elev_nil = "missing"
            unread.append({"label": elev_label, "text": elev})

    eruption_date, eruption_details = _parse_eruption(fields.get("ERUPTION DETAILS", ""))

    observation = _read_observation(fields, issue_iso=issue, unread=unread)
    forecasts = _read_ash_forecasts(
        fields, issue_iso=issue, observed_iso=observation["observation_time"], unread=unread
    )

    remarks = " ".join(fields.get("RMK", "").split())
    remarks_nil = not remarks or remarks.upper() == "NIL"

    next_adv = _next_advisory(fields["NXT ADVISORY"], issue_iso=issue) if "NXT ADVISORY" in fields else {"read": True}
    if not next_adv["read"]:
        unread.append({"label": "NXT ADVISORY", "text": _clean(fields["NXT ADVISORY"])})

    return {
        "ir_version": 1,
        "product": "VAA",
        # F26 theme V2 / TC-F26-006 - advisory root under product=vaa (never VolcanicAshSIGMET).
        "iwxxm_root": "VolcanicAshAdvisory",
        "issue_time": issue,
        "vaac": fields.get("VAAC", "UNKNOWN"),
        "volcano": fields.get("VOLCANO", "UNKNOWN"),
        "area": fields.get("AREA", ""),
        "advisory_number": fields.get("ADVISORY NR", ""),
        "information_source": fields.get("INFO SOURCE", ""),
        "eruption_details": eruption_details,
        "eruption_date": eruption_date,
        "lat": psn[0] if psn else None,
        "lon": psn[1] if psn else None,
        "position_nil_reason": psn_nil,
        "source_elevation_m": elev_value if elev_unit == "M" else None,
        "source_elevation_ft": elev_value if elev_unit == "FT" else None,
        "source_elevation_nil_reason": elev_nil,
        "area_nil_reason": _nil_reason(fields.get("AREA", "")),
        "advisory_number_nil_reason": _nil_reason(fields.get("ADVISORY NR", "")),
        "information_source_nil_reason": _nil_reason(fields.get("INFO SOURCE", "")),
        "eruption_details_nil_reason": _nil_reason(eruption_details),
        **observation,
        "forecasts": forecasts,
        "remarks": "" if remarks_nil else remarks,
        "remarks_nil": remarks_nil,
        "next_advisory_time": next_adv.get("time"),
        "next_advisory_before": next_adv.get("before", False),
        "next_advisory_nil_reason": next_adv.get("nil_reason"),
        "unread_lines": unread,
        "raw": text,
    }
