"""SWXA (Space Weather Advisory) TAC → IR parser (F28 / EV-029 M11)."""

from __future__ import annotations

import re
from itertools import pairwise
from typing import Any

from tac2iwxxm.slot_builders.labelled_lines import LabelledLines, nearest_time, read_time
from tac2iwxxm.unread_text import TacReader

_TITLE = "SWX ADVISORY"
_HOURS = (6, 12, 18, 24)
_LABELS = frozenset(
    {"STATUS", "DTG", "SWXC", "SWX EFFECT", "ADVISORY NR", "NR RPLC", "OBS SWX", "FCST SWX", "RMK", "NXT ADVISORY"}
    | {f"FCST SWX +{hours} HR" for hours in _HOURS}
)
# Forecast labels vary: "+6 HR", "+6HR", "+06 HR", no colon.
_FCST_LABEL = re.compile(r"(?mi)^[ \t]*FCST[ \t]+SWX[ \t]*\+[ \t]*0?(6|12|18|24)[ \t]*HRS?\b[ \t]*:?")
_DAY_HHMM = re.compile(r"\b(\d{2})\s*/\s*(\d{4})\s*Z?(?!\w)")
_NO_SWX = re.compile(r"\bNO\s+SWX\s+EXP\b")
_NOT_AVAILABLE = re.compile(r"\bNOT\s+(?:AVBL|AVAILABLE)\b")
_EFFECT = re.compile(r"\b(?P<effect>HF[ _]COM|SATCOM|GNSS|RADIATION)(?:\s+(?P<intensity>MOD|SEV))?\b")
_INTENSITY = re.compile(r"\b(?:SEV|MOD)\b")
# Old advisories write DAYLIGHT SIDE; the 2025 template writes DAYSIDE. The IR keeps DAYSIDE
# and the emitter picks the code-list entry of the IWXXM release.
_LOCATION = re.compile(r"\b(?:HNH|MNH|EQN|EQS|MSH|HSH|DAYSIDE|NIGHTSIDE|(?P<old>DAYLIGHT[ _]SIDE))\b")
_LON = r"(?:1[0-7]\d[0-5]\d|0\d\d[0-5]\d|180(?:00)?|1[0-7]\d|0\d\d)"
_LAT = r"(?:[0-8]\d[0-5]\d|90(?:00)?|[0-8]\d)"
_VERTEX = re.compile(rf"\b([NS])({_LAT})\s+([EW])({_LON})\b")
_LONGITUDES = re.compile(rf"\b([EW])({_LON})\s*-\s*([EW])({_LON})\b")
_LEVELS = re.compile(r"\b(?:ABV\s+FL(?P<above>\d{3})|FL(?P<lower>\d{3})\s*[-/]\s*(?:FL)?(?P<upper>\d{3}))\b")
_NEXT_TIME = re.compile(r"\b(?:WILL|BE|ISSUED|BY)\b")
_NO_NEXT = re.compile(r"\bNO\s+FURTHER(?:\s+ADVISOR(?:IES|Y))?\b")
_JOINING = re.compile(r"AND")
_MAX_REPLACED = 4


def _degrees(letter: str, digits: str, whole: int) -> float:
    """
    Read one coordinate in degrees, or in degrees and minutes.

    Parameters
    ----------
    letter : str
        ``N``, ``S``, ``E`` or ``W``.
    digits : str
        Digits after the letter.
    whole : int
        Number of digits for whole degrees.

    Returns
    -------
    float
        Degrees, south and west negative.

    Examples
    --------
    >>> _degrees("S", "3030", 2), _degrees("E", "015", 3)
    (-30.5, 15.0)
    """
    value = int(digits[:whole]) + int(digits[whole:] or 0) / 60
    return -value if letter in "SW" else value


def _read_polygon(reader: TacReader) -> list[tuple[float, float]]:
    """
    Take the points of a region given by coordinates.

    Parameters
    ----------
    reader : TacReader
        Text of one intensity. Fewer than three points stay unread.

    Returns
    -------
    list[tuple[float, float]]
        Closed ring of ``(latitude, longitude)``, empty when there is none.

    Examples
    --------
    >>> _read_polygon(TacReader("N80 W180-N7030 E015-S10 E020"))
    [(80.0, -180.0), (70.5, 15.0), (-10.0, 20.0), (80.0, -180.0)]
    """
    found = list(_VERTEX.finditer(reader.text))
    points = [(_degrees(m[1], m[2], 2), _degrees(m[3], m[4], 3)) for m in found]
    if len(set(points)) < 3:
        return []
    for match in found:
        reader.mark(*match.span())
    return points if points[0] == points[-1] else [*points, points[0]]


def _read_region(text: str) -> tuple[dict[str, Any] | None, TacReader]:
    """
    Read the regions and levels of one intensity.

    Parameters
    ----------
    text : str
        Text from one intensity word up to the next.

    Returns
    -------
    tuple[dict[str, Any] | None, TacReader]
        The region, or ``None`` when the text has none, and the text not read.
    """
    reader = TacReader(text)
    locations = ["DAYSIDE" if match["old"] else match[0] for match in reader.take_all(_LOCATION)]
    polygon = _read_polygon(reader)
    if not locations and not polygon:
        return None, TacReader(text)
    region: dict[str, Any] = {"locations": locations, "polygon": polygon, "longitudes": None}
    # Longitudes limit a latitude band; a side of the Earth is a circle and has no such limit.
    if set(locations) - {"DAYSIDE", "NIGHTSIDE"} and (match := reader.take(_LONGITUDES)):
        west, east = _degrees(match[1], match[2], 3), _degrees(match[3], match[4], 3)
        # W180-E180 is the whole band.
        region["longitudes"] = None if abs(west) == abs(east) == 180 else (west, east)
    levels = reader.take(_LEVELS)
    region["lower_fl"] = int(levels["above"] or levels["lower"]) if levels else None
    region["upper_fl"] = int(levels["upper"]) if levels and levels["upper"] else None
    return region, reader


def _parse_intensity_regions(body: str, *, intensities: tuple[str, ...] = ()) -> tuple[list[dict[str, Any]], list[str]]:
    """
    Parse the intensities and regions of one analysis line.

    Parameters
    ----------
    body : str
        Analysis text after the day and time group.
    intensities : tuple[str, ...], optional
        Intensities of the effect line, for regions that have none of their own.

    Returns
    -------
    tuple[list[dict[str, Any]], list[str]]
        One group for each intensity, and the text left out. ``locations`` holds
        SpaceWxLocation codes, ``longitudes`` limits them, ``polygon`` holds points
        and ``lower_fl`` / ``upper_fl`` the levels.

    Examples
    --------
    >>> groups, unread = _parse_intensity_regions("SEV HNH E120-W060 ABV FL340 NEAR POLE")
    >>> groups[0]["intensity"], groups[0]["locations"], groups[0]["longitudes"], groups[0]["lower_fl"], unread
    ('SEV', ['HNH'], (120.0, -60.0), 340, ['NEAR POLE'])
    """
    starts = [0, *(match.start() for match in _INTENSITY.finditer(body)), len(body)]
    groups: list[dict[str, Any]] = []
    unread: list[str] = []
    for start, end in pairwise(starts):
        text = body[start:end]
        region, reader = _read_region(text)
        own = reader.take(_INTENSITY) if region else None
        given = (own[0],) if own else intensities
        if region is None or not given:
            unread.extend(TacReader(text).unread(_JOINING))
            continue
        groups.extend({"intensity": intensity, **region} for intensity in given)
        unread.extend(reader.unread(_JOINING))
    # One level at the end of the line holds for every region of the line.
    if groups and all(group["lower_fl"] is None for group in groups[:-1]):
        for group in groups:
            group["lower_fl"], group["upper_fl"] = groups[-1]["lower_fl"], groups[-1]["upper_fl"]
    return groups, unread


def _read_analysis(
    report: LabelledLines, label: str, *, issue_iso: str, intensities: tuple[str, ...]
) -> dict[str, Any] | None:
    """
    Read an observation or forecast line.

    Parameters
    ----------
    report : LabelledLines
        Advisory; text that is not read is recorded there.
    label : str
        Label of the line.
    issue_iso : str
        Issue time.
    intensities : tuple[str, ...]
        Intensities of the effect line.

    Returns
    -------
    dict[str, Any] | None
        ``time``, ``no_swx_exp`` and ``groups``, or ``None`` when there is no such line.
    """
    if not report.value(label):
        return None
    reader = TacReader(report.value(label).upper())
    match = _DAY_HHMM.search(reader.text)
    time = nearest_time(match[1], match[2], issue_iso) if match else None
    if match and time:
        reader.mark(*match.span())
    none_expected = reader.take(_NO_SWX) is not None
    reader.take(_NOT_AVAILABLE)
    groups: list[dict[str, Any]] = []
    unread = reader.unread()
    if not none_expected:
        found = [_parse_intensity_regions(text, intensities=intensities) for text in unread]
        groups = [group for part, _ in found for group in part]
        unread = [text for _, part in found for text in part]
    for text in unread:
        report.leave_out(label, text)
    return {"time": time, "no_swx_exp": none_expected, "groups": groups}


def _read_effects(report: LabelledLines) -> list[tuple[str, str | None]]:
    """
    Read the effect line.

    Templates before 2025 put the intensity here: ``HF COM MOD AND GNSS MOD``.

    Parameters
    ----------
    report : LabelledLines
        Advisory; text that is not read is recorded there.

    Returns
    -------
    list[tuple[str, str | None]]
        Effect code and intensity.
    """
    reader = TacReader(report.value("SWX EFFECT").upper())
    effects = [(match["effect"].replace(" ", "_"), match["intensity"]) for match in reader.take_all(_EFFECT)]
    for text in reader.unread(_JOINING):
        report.leave_out("SWX EFFECT", text)
    return effects


def _read_next_advisory(report: LabelledLines, *, issue_iso: str) -> tuple[str | None, bool]:
    """
    Read the time of the next advisory.

    Parameters
    ----------
    report : LabelledLines
        Advisory; text that is not read is recorded there.
    issue_iso : str
        Issue time.

    Returns
    -------
    tuple[str | None, bool]
        ISO time, and whether there is no next advisory.
    """
    reader = TacReader(report.value("NXT ADVISORY").upper())
    none_follows = reader.take(_NO_NEXT) is not None
    time = None if none_follows else read_time(reader, issue_iso=issue_iso)
    for text in reader.unread(_NEXT_TIME if time else None):
        report.leave_out("NXT ADVISORY", text)
    return time, none_follows


def _read_replaced(report: LabelledLines) -> list[str]:
    """
    Read the numbers of the replaced advisories.

    Parameters
    ----------
    report : LabelledLines
        Advisory. IWXXM has room for four numbers; more are recorded there.

    Returns
    -------
    list[str]
        Advisory numbers.
    """
    numbers = report.value("NR RPLC").split()
    if numbers == ["NIL"]:
        return []
    report.leave_out("NR RPLC", " ".join(numbers[_MAX_REPLACED:]))
    return numbers[:_MAX_REPLACED]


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

    text = _FCST_LABEL.sub(lambda match: f"FCST SWX +{match[1]} HR: ", tac)
    report = LabelledLines(text, _TITLE, _LABELS, frozenset({"RMK"}))
    issue = report.time("DTG")
    if not issue:
        raise ValueError("SWXA missing/invalid DTG")
    swxc = report.value("SWXC")
    if not swxc:
        raise ValueError("SWXA missing SWXC")
    effects = _read_effects(report)
    if not effects:
        raise ValueError("SWXA missing/invalid SWX EFFECT")

    codes = list(dict.fromkeys(effect for effect, _ in effects))
    intensities = tuple(dict.fromkeys(intensity for _, intensity in effects if intensity))
    observation = _read_analysis(report, "OBS SWX", issue_iso=issue, intensities=intensities)
    forecasts: list[dict[str, Any]] = []
    for hours in (0, *_HOURS):
        label = f"FCST SWX +{hours} HR" if hours else "FCST SWX"
        if not hours and observation is not None:
            # IWXXM has room for five analyses: an observation or a forecast for now, then four forecasts.
            report.leave_out(label, report.value(label))
            continue
        parsed = _read_analysis(report, label, issue_iso=issue, intensities=intensities)
        if parsed is not None:
            forecasts.append({**parsed, "horizon_hours": hours})

    remarks = report.value("RMK")
    remarks_nil = remarks.upper() == "NIL"
    next_time, next_nil = _read_next_advisory(report, issue_iso=issue)
    return {
        "product": "SWXA",
        "iwxxm_root": "SpaceWeatherAdvisory",
        "issue_time": issue,
        "swxc": swxc,
        "effect": codes[0],
        "effects": codes,
        "phenomena": [f"{effect}_{intensity}" for effect, intensity in effects if intensity],
        "advisory_number": report.value("ADVISORY NR"),
        "replaced_advisory_numbers": _read_replaced(report),
        "observation": observation,
        "forecasts": forecasts,
        "remarks": None if remarks_nil else remarks,
        "remarks_nil": remarks_nil,
        "next_advisory_time": next_time,
        "next_advisory_nil": next_nil,
        "unread_lines": report.unread,
    }


__all__ = ["parse_swxa"]
