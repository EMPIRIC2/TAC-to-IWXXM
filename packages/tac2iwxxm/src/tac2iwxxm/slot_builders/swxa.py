"""SWXA (Space Weather Advisory) TAC → IR parser (F28 / EV-029 M11)."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.time_anchor import short_dtg_to_iso

_FIELD_LINE = re.compile(r"^(?P<key>[A-Z0-9 /+]+?):\s*(?P<val>.*)$")
_DTG_SHORT = re.compile(r"(?P<yyyy>\d{4})(?P<mm>\d{2})(?P<dd>\d{2})/(?P<hh>\d{2})(?P<mi>\d{2})Z")
_DAY_HHMM = re.compile(r"(?P<dd>\d{2})/(?P<hh>\d{2})(?P<mi>\d{2})Z")
_EFFECT_MAP = {
    "HF COM": "HF_COM",
    "HF_COM": "HF_COM",
    "SATCOM": "SATCOM",
    "GNSS": "GNSS",
    "RADIATION": "RADIATION",
}
_INTENSITY = frozenset({"SEV", "MOD"})
_LOCATION = frozenset({"HNH", "MNH", "EQN", "EQS", "MSH", "HSH", "DAYSIDE", "NIGHTSIDE"})
# Old advisories write DAYLIGHT SIDE; the 2025 template writes DAYSIDE. The IR keeps DAYSIDE
# and the emitter picks the code-list entry of the IWXXM release.
_DAYLIGHT_SIDE = re.compile(r"\bDAYLIGHT[ _]SIDE\b")
_VERTEX = re.compile(r"\b(?P<ns>[NS])(?P<lat>\d{2})(?P<latm>\d{2})?\s+(?P<ew>[EW])(?P<lon>\d{3})(?P<lonm>\d{2})?\b")
_ABOVE_FL = re.compile(r"\bABV\s+FL(?P<fl>\d{3})\b")
_PHENOMENON_INTENSITY = re.compile(r"^(?P<effect>.+?)\s+(?P<intensity>MOD|SEV)$")


def _fields(text: str) -> dict[str, str]:
    """
    Internal helper ``_fields``.

    Parameters
    ----------
    text : str
        Argument ``text``.

    Returns
    -------
    dict[str, str]
        Return value.
    """
    out: dict[str, str] = {}
    current_key: str | None = None
    for raw in text.splitlines():
        line = raw.rstrip()
        if not line.strip():
            continue
        match = _FIELD_LINE.match(line.strip())
        if match and re.fullmatch(r"[A-Z0-9 /+]+", match.group("key").strip()):
            current_key = re.sub(r"\s+", " ", match.group("key").strip().upper())
            out[current_key] = match.group("val").strip()
            continue
        if current_key is not None:
            cont = line.strip()
            if cont:  # pragma: no branch — blank lines already skipped above
                prev = out.get(current_key, "")
                out[current_key] = f"{prev} {cont}".strip() if prev else cont
    return out


def _parse_dtg(token: str) -> str | None:
    """
    Internal helper ``_parse_dtg``.

    Parameters
    ----------
    token : str
        Argument ``token``.

    Returns
    -------
    str | None
        Return value.
    """
    token = token.strip().replace(" ", "")
    m = _DTG_SHORT.search(token)
    if m:
        return f"{m.group('yyyy')}-{m.group('mm')}-{m.group('dd')}T{m.group('hh')}:{m.group('mi')}:00Z"
    # DD/HHMMZ without a year: bulletin anchor or current UTC date (conversion time).
    return short_dtg_to_iso(token)


def _day_hhmm_to_iso(token: str, *, issue_iso: str) -> str | None:
    """
    Internal helper ``_day_hhmm_to_iso``.

    Parameters
    ----------
    token : str
        Argument ``token``.

    issue_iso : str
        Argument ``issue_iso``.

    Returns
    -------
    str | None
        Return value.
    """
    m = _DAY_HHMM.search(token.replace(" ", ""))
    if m is None:
        return None
    return f"{issue_iso[0:4]}-{issue_iso[5:7]}-{m.group('dd')}T{m.group('hh')}:{m.group('mi')}:00Z"


def _polygon(body: str) -> list[tuple[float, float]]:
    """
    Return the latitude and longitude points written in one analysis line.

    Parameters
    ----------
    body : str
        Analysis text, for example ``MOD N80 W180-N70 W075-N80 W180 ABV FL400``.

    Returns
    -------
    list[tuple[float, float]]
        ``(latitude, longitude)`` in degrees, south and west negative.

    Examples
    --------
    >>> _polygon("MOD N80 W180-N7030 E015-N80 W180")
    [(80.0, -180.0), (70.5, 15.0), (80.0, -180.0)]
    """
    points: list[tuple[float, float]] = []
    for match in _VERTEX.finditer(body):
        lat = int(match.group("lat")) + int(match.group("latm") or 0) / 60
        lon = int(match.group("lon")) + int(match.group("lonm") or 0) / 60
        points.append((-lat if match.group("ns") == "S" else lat, -lon if match.group("ew") == "W" else lon))
    return points


def _parse_intensity_regions(body: str) -> list[dict[str, Any]]:
    """
    Parse the intensity and region part of one analysis line.

    Parameters
    ----------
    body : str
        Analysis text after the day and time group.

    Returns
    -------
    list[dict[str, Any]]
        One group for each intensity. ``locations`` holds SpaceWxLocation
        codes, ``polygon`` holds points when the line gives coordinates, and
        ``lower_fl`` holds the level of ``ABV FLnnn``.
    """
    upper_body = _DAYLIGHT_SIDE.sub("DAYSIDE", body.upper())
    above = _ABOVE_FL.search(upper_body)
    lower_fl = int(above.group("fl")) if above else None
    polygon = _polygon(upper_body)
    groups: list[dict[str, Any]] = []
    current_intensity: str | None = None
    current_locs: list[str] = []

    def close_group() -> None:
        """
        Store the open group when it has a region.
        """
        if current_intensity is not None and (current_locs or polygon):
            groups.append(
                {
                    "intensity": current_intensity,
                    "locations": list(current_locs),
                    "polygon": [] if current_locs else polygon,
                    "lower_fl": lower_fl,
                }
            )

    for upper in upper_body.split():
        if upper in _INTENSITY:
            close_group()
            current_intensity = upper
            current_locs = []
            continue
        # Location codes only; coordinates and levels are read from the whole line.
        if upper in _LOCATION:
            if current_intensity is None:
                current_intensity = "MOD"
            current_locs.append(upper)
    if current_intensity is None and polygon:
        current_intensity = "MOD"
    close_group()
    return groups


def _parse_obs_or_fcst(raw: str, *, issue_iso: str) -> dict[str, Any] | None:
    """
    Internal helper ``_parse_obs_or_fcst``.

    Parameters
    ----------
    raw : str
        Argument ``raw``.

    issue_iso : str
        Argument ``issue_iso``.

    Returns
    -------
    dict[str, Any] | None
        Return value.
    """
    text = raw.strip()
    if not text:
        return None
    if re.search(r"\bNO\s+SWX\s+EXP\b", text, re.IGNORECASE):
        time_iso = _day_hhmm_to_iso(text, issue_iso=issue_iso)
        return {"time": time_iso, "no_swx_exp": True, "groups": []}
    time_iso = _day_hhmm_to_iso(text, issue_iso=issue_iso)
    # Drop leading dd/hhmmZ token before intensity/region grammar.
    body = _DAY_HHMM.sub("", text, count=1).strip()
    groups = _parse_intensity_regions(body)
    return {"time": time_iso, "no_swx_exp": False, "groups": groups}


def parse_swxa(tac: str, *, product: str = "SWXA") -> dict[str, Any]:
    """
    Parse Space Weather Advisory TAC into IR for annex3 emit.

    Parameters
    ----------
    tac : str
        SWX ADVISORY text.

    product : str, optional
        Must be ``SWXA``.

    Returns
    -------
    dict[str, Any]
        Intermediate representation for ``emit_swxa_annex3``.

    Raises
    ------
    ValueError
        When product is wrong or required fields are missing.
    """
    if product.upper() != "SWXA":
        raise ValueError(f"SWXA parser expected product SWXA, found {product!r}")
    if not re.search(r"\bSWX\s+ADVISORY\b", tac, re.IGNORECASE):
        raise ValueError("SWXA TAC missing SWX ADVISORY header")

    fields = _fields(tac)
    issue = _parse_dtg(fields.get("DTG", ""))
    if not issue:
        raise ValueError("SWXA missing/invalid DTG")
    swxc = fields.get("SWXC", "").strip()
    if not swxc:
        raise ValueError("SWXA missing SWXC")

    effect_raw = fields.get("SWX EFFECT", "").strip().upper()
    effect = _EFFECT_MAP.get(effect_raw, effect_raw.replace(" ", "_") if effect_raw else "")
    # Templates before 2025 put the intensity in the effect line: HF COM MOD AND GNSS MOD.
    phenomena = [
        f"{_EFFECT_MAP.get(m.group('effect'), m.group('effect').replace(' ', '_'))}_{m.group('intensity')}"
        for m in (_PHENOMENON_INTENSITY.match(part.strip()) for part in effect_raw.split(" AND "))
        if m is not None
    ]
    advisory_number = fields.get("ADVISORY NR", "").strip()
    replaced = fields.get("NR RPLC", "").strip()
    replaced_list = [p for p in re.split(r"\s+", replaced) if p] if replaced else []

    observation = _parse_obs_or_fcst(fields.get("OBS SWX", ""), issue_iso=issue)
    forecasts: list[dict[str, Any]] = []
    for hours in (0, 6, 12, 18, 24):
        key = f"FCST SWX +{hours} HR" if hours else "FCST SWX"
        parsed = _parse_obs_or_fcst(fields.get(key, ""), issue_iso=issue)
        if parsed is not None:
            parsed["horizon_hours"] = hours
            forecasts.append(parsed)

    rmk = fields.get("RMK", "").strip()
    remarks_nil = rmk.upper() == "NIL"
    nxt = fields.get("NXT ADVISORY", "").strip()
    next_nil = "NO FURTHER" in nxt.upper()
    next_time: str | None = None
    if not next_nil and nxt:
        # WILL BE ISSUED BY yyyymmdd/hhmmZ
        next_time = _parse_dtg(nxt)

    return {
        "product": "SWXA",
        "iwxxm_root": "SpaceWeatherAdvisory",
        "issue_time": issue,
        "swxc": swxc,
        "effect": effect,
        "phenomena": phenomena,
        "advisory_number": advisory_number,
        "replaced_advisory_numbers": replaced_list,
        "observation": observation,
        "forecasts": forecasts,
        "remarks": None if remarks_nil else rmk,
        "remarks_nil": remarks_nil,
        "next_advisory_time": next_time,
        "next_advisory_nil": next_nil,
    }


__all__ = ["parse_swxa"]
