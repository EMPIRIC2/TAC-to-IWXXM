"""Read US convective and domestic SIGMETs."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.geometry.reference_point import parse_vor_reference_geometry
from tac2iwxxm.slot_builders.sigmet_airmet.hazard import collect_unread
from tac2iwxxm.slot_builders.sigmet_airmet.heading import parse_sequence_token
from tac2iwxxm.slot_builders.sigmet_airmet.motion_levels import apply_levels
from tac2iwxxm.slot_builders.sigmet_airmet.patterns import SIG_PHENOMENA
from tac2iwxxm.slot_builders.sigmet_airmet.phenomena import detect_phenomenon, take_phenomenon
from tac2iwxxm.slot_builders.sigmet_airmet.validity import parse_until_token, parse_valid
from tac2iwxxm.unread_text import TacReader

# Hazard of a United States convective SIGMET, such as ``AREA TS`` or ``LINE SEV EMBD TS``.
_CONVECTIVE_HAZARD = re.compile(
    r"\b(?:AREA|LINE|ISOL)\s+(?:(?:SEV|EMBD)\s+){0,2}TS\b",
    re.IGNORECASE,
)


_CONVECTIVE_MOTION = re.compile(r"\bMOV\s+FROM\s+(?P<dir>\d{3})(?P<spd>\d{2,3})KT\b", re.IGNORECASE)


# Words that end the area of a convective SIGMET.
_CONVECTIVE_AREA_END = re.compile(r"\b(?:DVLPG|INTSF|DMSHG|AREA|LINE|ISOL)\b", re.IGNORECASE)


_CONVECTIVE_SIGMET = re.compile(
    r"^(?:SIG(?!MET)[A-Z0-9]*\s+)?"
    r"(?:(?P<unit>(?!SIG)[A-Z]{4})\s+(?:WST\s+\d{6}\s+)?)?"
    r"CONVECTIVE\s+SIGMET\s+(?P<tag>\S+)\s+"
    r"VALID\s+UNTIL\s+(?P<until>\d{4,6})Z\s+(?P<states>.+?)\s+FROM\s+(?P<body>.*)$",
    re.DOTALL | re.IGNORECASE,
)


# US domestic non-convective WS (FMH / WSUS): phonetic series + VALID UNTIL (Z optional).
# Example: ``BOSQ WS 270354 SIGMET QUEBEC 5 VALID UNTIL 270754 NH … FROM …``.
_US_DOMESTIC_WS_SIGMET = re.compile(
    r"^(?:(?P<unit>(?!SIG|CON)[A-Z]{4})\s+WS\s+(?P<issue>\d{6})\s+)?"
    r"SIGMET\s+(?P<seq>(?:[A-Z]+\s+\d+|[A-Z]?\d+))\s+"
    r"VALID\s+UNTIL\s+(?P<until>\d{4,6})Z?\s+"
    r"(?P<states>.+?)\s+FROM\s+(?P<body>.*)$",
    re.DOTALL | re.IGNORECASE,
)


# Hazard lead-in after the closed FROM ring on domestic WS bodies.
_US_DOMESTIC_WS_HAZARD_SPLIT = re.compile(
    r"\b(?:OCNL|ISOL|OBSC|EMBD|FRQ|SQL|SEV|HVY|RDOACT|TC|VA|MOD)\b",
    re.IGNORECASE,
)


_US_DOMESTIC_WS_BLW = re.compile(r"\bBLW\s+(?:FL)?(?P<fl>\d{2,3})\b", re.IGNORECASE)


def parse_convective_sigmet(
    text: str,
    *,
    issue_day: int | None = None,
    office: str | None = None,
) -> dict[str, Any] | None:
    """
    Read a United States convective SIGMET.

    Parameters
    ----------
    text : str
        Text of the report.
    issue_day : int | None, optional
        Day of issue, for a time without a day.
    office : str | None, optional
        Office of the bulletin heading.

    Returns
    -------
    dict[str, Any] | None
        Values read, or None when the report has another form.

    Examples
    --------
    >>> parse_convective_sigmet("TTZP SIGMET 1 VALID 301000/301400 TTPP-")
    """
    match = _CONVECTIVE_SIGMET.match(text)
    if match is None:
        return None
    body = re.split(
        r"\b(?:OUTLOOK|REF\s+INTL)\b",
        match.group("body"),
        maxsplit=1,
        flags=re.IGNORECASE,
    )[0].strip()
    tag = match.group("tag").upper()
    named_unit = match.group("unit")
    unit = (named_unit or office or "MKCC").upper()
    to_d, to_h, to_m = parse_until_token(match.group("until"), issue_day=issue_day)
    # Active period ends at UNTIL; issue ~2h earlier (NWS convective convention).
    from_h = to_h - 2
    from_d = to_d
    from_m = to_m
    if from_h < 0:
        from_h += 24
        from_d = max(1, from_d - 1)
    states = " ".join(match.group("states").upper().split())
    ir: dict[str, Any] = {
        "ir_version": 1,
        "product": "SIGMET",
        "fir": unit,
        "mwo": "KKCI",
        "sequence": 0,
        "valid_from_day": from_d,
        "valid_from_hour": from_h,
        "valid_from_minute": from_m,
        "valid_to_day": to_d,
        "valid_to_hour": to_h,
        "valid_to_minute": to_m,
        "convective": True,
        "convective_tag": tag,
        "fir_name": f"{unit} FIC",
        "raw": text,
    }
    reader = TacReader(match.group("body"))
    hazard = reader.take(_CONVECTIVE_HAZARD)
    motion = reader.take(_CONVECTIVE_MOTION)
    if motion is not None:
        ir["motion_dir_deg"] = int(motion.group("dir"))
        ir["motion_speed_kt"] = int(motion.group("spd"))
    apply_levels(ir, reader)
    geom_src = _CONVECTIVE_AREA_END.split(body, maxsplit=1)[0]
    vor_geometry = parse_vor_reference_geometry(f"FROM {geom_src}")
    if vor_geometry is not None:
        ir["geometry"] = vor_geometry
        reader.mark(0, len(geom_src))
    # IWXXM has no element for the tag, the states and this list of hazards.
    ir["us_only_text"] = [tag, states]
    if hazard is not None:
        ir["us_only_text"].append(hazard.group())
    collect_unread(ir, header=reader.unread())
    return ir


def parse_us_domestic_ws_sigmet(
    text: str,
    *,
    issue_day: int | None = None,
    issue_hour: int | None = None,
    issue_minute: int | None = None,
    office: str | None = None,
) -> dict[str, Any] | None:
    """
    Parse a US domestic non-convective WS SIGMET (``VALID UNTIL`` form).

    Parameters
    ----------
    text : str
        Normalized SIGMET TAC (AHL already stripped).

    issue_day : int | None, optional
        Day of month from the WMO abbreviated heading.

    issue_hour : int | None, optional
        Hour from the WMO abbreviated heading.

    issue_minute : int | None, optional
        Minute from the WMO abbreviated heading.

    office : str | None, optional
        Issuing CCCC from the abbreviated heading when the body has no unit id.

    Returns
    -------
    dict[str, Any] | None
        Intermediate representation, or ``None`` when the text is not this form.
    """
    match = _US_DOMESTIC_WS_SIGMET.match(text)
    if match is None:
        return None
    body = match.group("body").strip()
    geom_src = _US_DOMESTIC_WS_HAZARD_SPLIT.split(body, maxsplit=1)[0]
    named_unit = match.group("unit")
    unit = (named_unit or office or "KKCI").upper()
    until_raw = match.group("until")
    to_d, to_h, to_m = parse_until_token(until_raw, issue_day=issue_day)
    issue_token = match.group("issue")
    if issue_token:
        from_d, from_h, from_m = parse_valid(issue_token)
    elif issue_day is not None and issue_hour is not None and issue_minute is not None:
        from_d, from_h, from_m = issue_day, issue_hour, issue_minute
    else:
        # Domestic WS periods are commonly four hours when only UNTIL is present.
        from_h = to_h - 4
        from_d = to_d
        from_m = to_m
        if from_h < 0:
            from_h += 24
            from_d = max(1, from_d - 1)
    seq_num, seq_label = parse_sequence_token(match.group("seq"))
    states = " ".join(match.group("states").upper().split())
    mwo = (office or "KKCI").upper()
    ir: dict[str, Any] = {
        "ir_version": 1,
        "product": "SIGMET",
        "fir": unit,
        "mwo": mwo,
        "sequence": seq_num,
        "valid_from_day": from_d,
        "valid_from_hour": from_h,
        "valid_from_minute": from_m,
        "valid_to_day": to_d,
        "valid_to_hour": to_h,
        "valid_to_minute": to_m,
        "fir_name": f"{unit} FIC",
        "raw": text,
        "us_domestic_ws": True,
    }
    if seq_label != str(seq_num):
        ir["sequence_label"] = seq_label
    phenomenon = detect_phenomenon(body, SIG_PHENOMENA)
    if phenomenon is not None:
        ir["phenomenon"] = phenomenon
    reader = TacReader(body)
    if not ir.get("cancel") and not ir.get("phenomenon"):
        # Fail closed before VOR geometry so missing-hazard TACs do not raise UnknownVOR.
        raise ValueError("SIGMET body missing phenomenon")
    blw = reader.take(_US_DOMESTIC_WS_BLW)
    if blw is not None:
        ir["top_fl"] = int(blw.group("fl"))
        ir["top_qualifier"] = "BLW"
    # Prefixed FROM so the VOR chain parser sees a closed ring before the hazard lead-in.
    vor_geometry = parse_vor_reference_geometry(f"FROM {geom_src}")
    if vor_geometry is not None:
        ir["geometry"] = vor_geometry
        reader.mark(0, len(geom_src))
    take_phenomenon(reader, phenomenon)
    collect_unread(ir, header=[states, *reader.unread()])
    return ir


__all__ = ["parse_convective_sigmet", "parse_us_domestic_ws_sigmet"]
