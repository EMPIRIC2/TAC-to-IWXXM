"""VONA (Volcano Observatory Notice for Aviation) TAC → IR parser (F32 / EV-032)."""

from __future__ import annotations

import re
from collections.abc import Callable
from typing import Any

import metar_shared.tac_patterns as _tac_patterns
from tac2iwxxm.slot_builders.labelled_lines import LabelledLines, read_time
from tac2iwxxm.unread_text import TacReader

_AHL_LINE = _tac_patterns.AHL_HEADING_LINE

_LABELS = frozenset(
    {
        "STATUS",
        "DTG",
        "VOLCANO",
        "PSN",
        "AREA",
        "SOURCE ELEV",
        "NOTICE NR",
        "CURRENT COLOUR CODE",
        "PREVIOUS COLOUR CODE",
        "SVO",
        "ACT STS",
        "ONSET",
        "DUR",
        "VA CLD HGT",
        "HGT SOURCE",
        "MOV",
        "CTC",
        "RMK",
        "NXT NOTICE",
    }
)
_FREE_TEXT = frozenset({"CTC", "RMK", "NXT NOTICE"})
_PSN = re.compile(
    r"\b(?P<ns>[NS])(?P<lat>[0-8]\d[0-5]\d|9000)\s+(?P<ew>[EW])(?P<lon>(?:0\d|1[0-7])\d[0-5]\d|18000)\b"
    r"|\b(?P<ns_tenths>[NS])(?P<lat_tenths>[0-8]\d[0-5]\d\d)\s+(?P<ew_tenths>[EW])(?P<lon_tenths>(?:0\d|1[0-7])\d[0-5]\d\d)\b"
)
# The notice says that there is no value.
_NO_VALUE = re.compile(r"NIL|NONE|UNKNOWN|NOT\s+(?:AVBL|AVAILABLE)|NO\s+VA(?:\s+CLD)?(?:\s+PRODUCED)?")
# XSD ``VolcanicAshCloudMovementType``.
_MOVEMENT = re.compile(r"\b(?:UNKNOWN|OBSCURED|VERTICAL|N[EW]?|S[EW]?|E|W)\b(?!-)")
_COLOUR = re.compile(r"\b(?:GREEN|YELLOW|ORANGE|RED|UNASSIGNED|UNKNOWN|NOT\s+GIVEN|NIL)\b")

# G-VONA-2: originatingCentre AIXM designator is not in TAC - fixture/registry map.
_SVO_DESIGNATORS: dict[str, str] = {
    "KVERT": "UHPP",
    "PHVO": "PHVO",
    "PAVO": "PAVO",
}

_ACT_STATUS: dict[str, str] = {
    "NIL": "NIL",
    "UNKNOWN": "UNKNOWN",
    "DECREASED ACT": "DECREASED_ACTIVITY",
    "DECREASED_ACTIVITY": "DECREASED_ACTIVITY",
    "HEIGHTENED UNREST": "HEIGHTENED_UNREST",
    "HEIGHTENED_UNREST": "HEIGHTENED_UNREST",
    "ERUPTION ONGOING": "ERUPTION_ONGOING",
    "ERUPTION_ONGOING": "ERUPTION_ONGOING",
    "ERUPTION OCCURRED": "ERUPTION_OCCURRED",
    "ERUPTION_OCCURRED": "ERUPTION_OCCURRED",
}

_METRES = {"M": 1.0, "KM": 1000.0, "FT": 0.3048}
_ELEV = re.compile(r"(?P<val>\d+(?:\.\d+)?)\s*(?P<uom>KM|M|FT)\b(?:\s*(?:AMSL|ASL)\b)?")
_FLIGHT_LEVEL = re.compile(r"\bFL\s?(?P<fl>\d{3})\b")


def _latlon(reader: TacReader) -> tuple[float, float] | None:
    """
    Take the position of the volcano.

    Parameters
    ----------
    reader : TacReader
        ``PSN`` line. A position that is not on the Earth stays unread.

    Returns
    -------
    tuple[float, float] | None
        Latitude and longitude in degrees, south and west negative.

    Examples
    --------
    >>> _latlon(TacReader("S12305 W045151"))
    (-12.51, -45.25)
    """
    match = reader.take(_PSN)
    if match is None:
        return None
    suffix = "" if match["ns"] else "_tenths"
    lat, lon = match["lat" + suffix], match["lon" + suffix]
    # Digits after the minutes are tenths of a minute.
    north = int(lat[:2]) + int(lat[2:]) / (60 * 10 ** len(lat[4:]))
    east = int(lon[:3]) + int(lon[3:]) / (60 * 10 ** len(lon[5:]))
    return (
        round(-north if match["ns" + suffix] == "S" else north, 2),
        round(-east if match["ew" + suffix] == "W" else east, 2),
    )


def _ahl_centre(tac: str) -> str | None:
    """
    Return the WMO CCCC on a leading abbreviated heading, when present.

    Parameters
    ----------
    tac : str
        VONA text, optionally starting with a WMO abbreviated heading.

    Returns
    -------
    str | None
        Four-letter originator, or ``None`` when the first line is not a heading.
    """
    lines = tac.splitlines()
    if not lines:
        return None
    match = _AHL_LINE.match(lines[0].strip())
    if match is None:
        return None
    parts = lines[0].split()
    return parts[1].upper() if len(parts) >= 2 else None


def _strip_gateway_question_padding(tac: str) -> str:
    """
    Drop ``?`` runs used as padding on truncated US VONA gateway files.

    Parameters
    ----------
    tac : str
        Raw VONA text.

    Returns
    -------
    str
        Text with question-mark padding removed when a field colon is present.
    """
    if "?" not in tac or ":" not in tac:
        return tac
    return re.sub(r"(?<=:)\s*\?+", "", tac)


def _parse_elevation_m(reader: TacReader) -> float | None:
    """
    Take a height, and the same height in another unit when it follows.

    Parameters
    ----------
    reader : TacReader
        Line with a height above mean sea level. Another height stays unread.

    Returns
    -------
    float | None
        Metres, or ``None``.

    Examples
    --------
    >>> reader = TacReader("5040FT (1536M) TO 6000FT")
    >>> _parse_elevation_m(reader), reader.unread()
    (1536.192, ['TO 6000FT'])
    """
    reader.text = re.sub(r"(?<=\d),(?=\d{3})", "", reader.text)
    match = reader.take(_ELEV)
    if match is None:
        return None
    metres = float(match["val"]) * _METRES[match["uom"]]
    same = re.search(rf"\(?{_ELEV.pattern}\)?", reader.text)
    if same and abs(float(same["val"]) * _METRES[same["uom"]] - metres) <= max(10, metres / 100):
        reader.mark(*same.span())
    return metres


def _parse_volcano(token: str) -> tuple[str, str | None]:
    """
    Internal helper ``_parse_volcano``.

    Parameters
    ----------
    token : str
        Argument ``token``.

    Returns
    -------
    tuple[str, str | None]
        Return value.
    """
    parts = token.strip().split()
    if not parts:
        return "", None
    if len(parts) >= 2 and re.fullmatch(r"\d{5,6}", parts[-1]):
        return " ".join(parts[:-1]), parts[-1]
    return token.strip(), None


def _map_activity(token: str) -> str | None:
    """
    Map ``ACT STS`` text to the schema value.

    Parameters
    ----------
    token : str
        ``ACT STS`` text.

    Returns
    -------
    str | None
        Schema value, or ``None`` when the text is not one of the template.

    Examples
    --------
    >>> _map_activity("DECREASED  ACT"), _map_activity("GROWING")
    ('DECREASED_ACTIVITY', None)
    """
    cleaned = " ".join(token.upper().split())
    return _ACT_STATUS.get(cleaned) or _ACT_STATUS.get(cleaned.replace(" ", "_"))


def _has_value(report: LabelledLines, label: str) -> bool:
    """
    Tell whether a line gives a value.

    Parameters
    ----------
    report : LabelledLines
        Notice.
    label : str
        Label of the line.

    Returns
    -------
    bool
        ``False`` for an absent line and for words such as ``NIL`` or ``NO VA CLD PRODUCED``.
    """
    value = report.value(label).upper()
    return bool(value) and _NO_VALUE.fullmatch(value) is None


def _read_line[Value](report: LabelledLines, label: str, read: Callable[[TacReader], Value]) -> Value | None:
    """
    Read one line and record the text that is left.

    Parameters
    ----------
    report : LabelledLines
        Notice.
    label : str
        Label of the line.
    read : Callable[[TacReader], Value]
        Takes the value from the line.

    Returns
    -------
    Value | None
        The value, or ``None`` when the line gives none.
    """
    if not _has_value(report, label):
        return None
    reader = TacReader(report.value(label).upper())
    value = read(reader)
    for text in reader.unread():
        report.leave_out(label, text)
    return value


def _word(pattern: re.Pattern[str]) -> Callable[[TacReader], str | None]:
    """
    Return a reader for one word of a list.

    Parameters
    ----------
    pattern : re.Pattern[str]
        Words that the schema has.

    Returns
    -------
    Callable[[TacReader], str | None]
        Takes the word, or gives ``None``.

    Examples
    --------
    >>> _word(_MOVEMENT)(TacReader("SW 20KT"))
    'SW'
    """

    def _take(reader: TacReader) -> str | None:
        """
        Take the first word of the list.

        Parameters
        ----------
        reader : TacReader
            Line of the notice.

        Returns
        -------
        str | None
            The word with single spaces.
        """
        match = reader.take(pattern)
        return " ".join(match[0].split()) if match else None

    return _take


def _ash_height(reader: TacReader) -> dict[str, float | int | None]:
    """
    Take the height of the ash cloud as metres or as a flight level.

    Parameters
    ----------
    reader : TacReader
        ``VA CLD HGT`` line.

    Returns
    -------
    dict[str, float | int | None]
        ``ash_cloud_height_m`` and ``ash_cloud_fl``, one of them ``None``.

    Examples
    --------
    >>> _ash_height(TacReader("FL250"))
    {'ash_cloud_height_m': None, 'ash_cloud_fl': 250}
    """
    level = reader.take(_FLIGHT_LEVEL)
    return {
        "ash_cloud_height_m": None if level else _parse_elevation_m(reader),
        "ash_cloud_fl": int(level["fl"]) if level else None,
    }


def parse_vona(tac: str, *, product: str = "VONA") -> dict[str, Any]:
    """
    Parse VONA TAC into IR for annex3 emit.

    Parameters
    ----------
    tac : str
        Standalone labeled VONA report (optional WM AHL line).

    product : str, optional
        Must be ``VONA``.

    Returns
    -------
    dict[str, Any]
        Intermediate representation for ``emit_vona_annex3``.

    Raises
    ------
    ValueError
        When product is wrong or required fields are missing.
    """
    if product.upper() != "VONA":
        raise ValueError(f"VONA parser expected product VONA, found {product!r}")

    text = _strip_gateway_question_padding(tac)
    centre = _ahl_centre(text)
    if not re.search(r"(?m)^\s*VONA\b", text):
        raise ValueError("VONA TAC missing VONA header")

    report = LabelledLines(text, "VONA", _LABELS, _FREE_TEXT)
    issue = report.time("DTG")
    if not issue:
        raise ValueError("VONA missing/invalid DTG")
    if not report.value("VOLCANO"):
        raise ValueError("VONA missing VOLCANO")
    volcano_name, iavcei = _parse_volcano(report.value("VOLCANO"))
    svo = report.value("SVO") or (centre or "")
    if not svo:
        raise ValueError("VONA missing SVO")
    if not report.value("CURRENT COLOUR CODE"):
        raise ValueError("VONA missing CURRENT COLOUR CODE")

    act_raw = report.value("ACT STS")
    activity = _map_activity(act_raw) if act_raw else "UNKNOWN"
    if activity is None:
        report.leave_out("ACT STS", act_raw)
    psn = _read_line(report, "PSN", _latlon)
    current, previous = (
        "NIL" if report.value(label) and not _has_value(report, label) else _read_line(report, label, _word(_COLOUR))
        for label in ("CURRENT COLOUR CODE", "PREVIOUS COLOUR CODE")
    )
    # UNKNOWN is a value of the schema for the movement.
    unknown_movement = report.value("MOV").upper() == "UNKNOWN"

    return {
        "product": "VONA",
        "iwxxm_root": "VolcanoObservatoryNoticeForAviation",
        "issue_time": issue,
        "phenomenon_time": issue,
        "volcano_name": volcano_name,
        "iavcei_number": iavcei,
        "position": {"lat": psn[0], "lon": psn[1]} if psn else None,
        "state_or_region": report.value("AREA"),
        "source_elevation_m": _read_line(report, "SOURCE ELEV", _parse_elevation_m),
        "notice_number": report.value("NOTICE NR"),
        "current_colour": current,
        "previous_colour": previous,
        "svo": svo,
        "originating_centre_designator": _SVO_DESIGNATORS.get(svo.upper()),
        "activity_status": activity or "UNKNOWN",
        "onset_time": _read_line(report, "ONSET", read_time),
        # ``convert`` warns about a duration that is not days, hours and minutes.
        "duration": report.value("DUR") if _has_value(report, "DUR") else None,
        "ash_cloud_height_m": None,
        "ash_cloud_fl": None,
        **(_read_line(report, "VA CLD HGT", _ash_height) or {}),
        "height_source": report.value("HGT SOURCE") if _has_value(report, "HGT SOURCE") else None,
        "movement": "UNKNOWN" if unknown_movement else _read_line(report, "MOV", _word(_MOVEMENT)),
        "contacts": report.value("CTC") or None,
        "remarks": report.value("RMK") or None,
        "next_notice": report.value("NXT NOTICE") or None,
        "unread_lines": report.unread,
    }


__all__ = ["parse_vona"]
