"""Read the change groups."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.slot_builders.taf.forecast_body import parse_forecast_body
from tac2iwxxm.slot_builders.taf.times import taf_day_hour_stamp, taf_valid_begin_stamp, taf_valid_end_stamp
from tac2iwxxm.unread_text import TacReader, note_unread

# Periods are optional so malformed Caribbean TEMPO/BECMG still delimit change
# groups (conditions must not collapse into base / prior BECMG).
CHANGE_TOKEN = (
    r"(?:"
    r"(?:PROB(?:30|40)\s+)?(?:TEMPO|EMPO)(?:\s+\d{4}/\d{4})?"
    r"|BECMG(?:\s+\d{4}/\d{4})?"
    r"|INTER(?:\s+\d{4}/\d{4})?"
    r"|FM\d{6}"
    r"|PROB(?:30|40)(?:\s+\d{4}/\d{4})?"
    r")"
)


_CHANGE_HEADER = re.compile(
    r"(?:PROB(?P<pct>30|40)\b\s*)?(?P<kind>TEMPO|EMPO|BECMG|INTER)?\b"
    r"(?:\s*(?P<from>\d{4})/(?P<to>\d{4}))?\s*(?P<body>.*)$",
    re.DOTALL,
)


_FM = re.compile(
    r"\bFM(?P<stamp>\d{6})\s*(?P<body>.*)$",
    re.DOTALL,
)


_CHANGE_GROUP = re.compile(
    rf"\b{CHANGE_TOKEN}\b.*?(?=\b{CHANGE_TOKEN}\b|$)",
    re.DOTALL,
)


def _change_header(chunk: str) -> tuple[dict[str, Any], re.Match[str]] | None:
    """
    Read the indicator of a change group, with its period and its conditions.

    Parameters
    ----------
    chunk : str
        One change group.

    Returns
    -------
    tuple[dict[str, Any], re.Match[str]] | None
        Indicator fields and the match with ``from``, ``to`` and ``body``, or ``None``.
    """
    match = _CHANGE_HEADER.match(chunk)
    if match is None or not (match.group("pct") or match.group("kind")):
        return None
    percent, kind = match.group("pct"), match.group("kind")
    fields: dict[str, Any] = {"change_indicator": "BECOMING" if kind == "BECMG" else "TEMPORARY_FLUCTUATIONS"}
    if percent:
        fields["change_indicator"] = f"PROBABILITY_{percent}" + ("_TEMPORARY_FLUCTUATIONS" if kind else "")
    if kind in {"EMPO", "INTER"}:
        # IWXXM has no INTER (BoM, under 30 minutes), so the word is kept for diagnostics.
        fields["tac_change_indicator"] = kind
    return fields, match


def _parse_from_group(ir: dict[str, Any], match: re.Match[str]) -> dict[str, Any]:
    """
    Read the start of an ``FM`` group, which lasts until the end of validity.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed TAF header.
    match : re.Match[str]
        Match of the group.

    Returns
    -------
    dict[str, Any]
        Indicator and period.
    """
    stamp = match.group("stamp")
    return {
        "change_indicator": "FROM",
        "phenomenon_begin": taf_day_hour_stamp(ir, stamp[:4], minute=int(stamp[4:])),
        "phenomenon_end": taf_valid_end_stamp(ir),
    }


def _parse_change_group(ir: dict[str, Any], chunk: str) -> dict[str, Any] | None:
    """
    Read one change group.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed TAF header. Text with no place in the IWXXM is added to ``unread_lines``.
    chunk : str
        One change group.

    Returns
    -------
    dict[str, Any] | None
        Change forecast, or ``None`` when the text is not a change group.
    """
    match = _FM.match(chunk)
    if match is not None:
        change = _parse_from_group(ir, match)
    else:
        header = _change_header(chunk)
        if header is None:
            note_unread(ir, chunk)
            return None
        change, match = header
        begin, end = match.group("from"), match.group("to")
        if begin is None and not match.group("body").strip() and match.group("kind") is None:
            # ``PROB40 FM...``: the probability belongs to no period that IWXXM can hold.
            note_unread(ir, chunk)
            return None
        change["phenomenon_begin"] = taf_day_hour_stamp(ir, begin) if begin else taf_valid_begin_stamp(ir)
        change["phenomenon_end"] = taf_day_hour_stamp(ir, end) if end else taf_valid_end_stamp(ir)
        if begin is None:
            change["period_missing"] = True
    reader = TacReader(match.group("body"))
    if not reader.text.strip():
        change["conditions_missing"] = True
    change.update(parse_forecast_body(reader))
    note_unread(ir, reader)
    return change


def parse_change_groups(ir: dict[str, Any], body: str) -> list[dict[str, Any]]:
    """
    Read every change group of a TAF.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed TAF header.
    body : str
        Text from the first change group.

    Returns
    -------
    list[dict[str, Any]]
        Change forecasts in text order.
    """
    changes = [_parse_change_group(ir, raw.strip()) for raw in _CHANGE_GROUP.findall(body)]
    return [change for change in changes if change is not None]


__all__ = ["CHANGE_TOKEN", "parse_change_groups"]
