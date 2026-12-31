"""Read a whole TAF."""

from __future__ import annotations

import re
from typing import Any

from metar_shared.time_tokens import find_taf_issue_time_hit, incomplete_issue_time_message
from tac2iwxxm.bulletin import BulletinSplitError, parse_ahl
from tac2iwxxm.slot_builders.taf.change_groups import CHANGE_TOKEN, parse_change_groups
from tac2iwxxm.slot_builders.taf.forecast_body import parse_forecast_body
from tac2iwxxm.slot_builders.taf.temperatures import parse_temperatures
from tac2iwxxm.unread_text import READ, TacReader, note_unread

_TAF = re.compile(
    r"^(?:TAF\s+)?(?:AMD\s+|COR\s+)?(?P<station>[A-Z][A-Z0-9]{3})\s+"
    r"(?P<issue>\d{6})Z\s+"
    r"(?:(?P<valid_from>\d{4})/(?P<valid_to>\d{4})\s+)?(?P<body>.*)$",
    re.DOTALL,
)


_NCLWS = re.compile(r"\bWS\d{3}/\d{5,6}KT\b")
_ALT_INHG = re.compile(r"\bA\d{4}\b")
_NIL = re.compile(r"\bNIL\b")
_CNL = re.compile(r"\bCNL\b")
_ICE_CRYSTALS = re.compile(r"(?<![\w/+-])IC(?![\w/])")
_REMARKS = re.compile(r"\bRMKS?\b")


# A report ends at ``=``. When that is missing, the next TAF heading ends it.
_REPORT_END = re.compile(r"=|\bTAF\s+(?:(?:AMD|COR)\s+)?[A-Z][A-Z0-9]{3}\s+\d{6}Z")


_TAF3_MARKER = re.compile(r"\bTAF3(?:\s+VALID\s+TL\s+\d{6})?\b")
_NZ_2000FT_WIND = re.compile(r"\b2000FT\s+WIND\s+(?:\d{3}|VRB)\d{2,3}(?:G\d{2,3})?KT\b")
_NZ_QNH_MNM_MAX = re.compile(r"\bQNH\s+MNM\s+(?P<mnm>\d{4})\s+MAX\s+(?P<max>\d{4})\b")


def _amendment_flags(joined: str) -> dict[str, bool]:
    """
    Say if a TAF is an amendment or a correction.

    Parameters
    ----------
    joined : str
        Text of the TAF on one line.

    Returns
    -------
    dict[str, bool]
        ``amendment`` and ``correction``.
    """
    upper = joined.upper()
    # "TAF AMD …" / "TAF COR …" (not station-embedded).
    return {
        "amendment": bool(re.search(r"\bTAF\s+AMD\b", upper)),
        "correction": bool(re.search(r"\bTAF\s+COR\b", upper)),
    }


def parse_taf(tac: str, *, product: str = "TAF") -> dict[str, Any]:
    """
    Parse a single TAF TAC report into a versioned IR dict.

    Parameters
    ----------
    tac : str
        TAC text (optional leading ``TAF`` keyword).

    product : str, optional
        Expected ``TAF``.

    Returns
    -------
    dict
        Intermediate representation for annex3 emit.

    Raises
    ------
    ValueError
        When the product mismatches or required groups are missing.
    """
    if product.upper() != "TAF":
        raise ValueError(f"product mismatch: expected TAF, found {product}")

    text = tac.strip()
    # Drop a leading abbreviated heading (FT/FC…) so GTS paste matches METAR/SPECI.
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    if len(lines) >= 2:
        try:
            parse_ahl(lines[0])
        except BulletinSplitError:
            pass
        else:
            lines = lines[1:]
    text = "\n".join(lines).strip().rstrip("=").strip()
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    joined = " ".join(lines)
    if not joined.upper().startswith("TAF"):
        joined = f"TAF {joined}"

    mods = _amendment_flags(joined)

    match = _TAF.match(joined)
    if match is None:
        upper = joined.upper()
        tokens = upper.replace("=", " ").split()
        hit = find_taf_issue_time_hit(tokens, core=upper, body_start=0)
        if hit is not None:
            raise ValueError(incomplete_issue_time_message(hit.token, kind=hit.kind))
        raise ValueError("unable to parse TAF header")

    issue = match.group("issue")
    body = match.group("body") or ""
    valid_from = match.group("valid_from")
    valid_to = match.group("valid_to")
    ir: dict[str, Any] = {
        "ir_version": 1,
        "product": "TAF",
        "station": match.group("station"),
        "issue_day": int(issue[0:2]),
        "issue_hour": int(issue[2:4]),
        "issue_minute": int(issue[4:6]),
        "amendment": mods["amendment"],
        "correction": mods["correction"],
        "raw": joined,
    }
    report, remarks, rest = _split_first_report(body)
    empty = _parse_empty_report(ir, report, has_period=valid_from is not None)
    if valid_from is None or valid_to is None:
        if not ir["nil"]:
            raise ValueError("unable to parse TAF header")
    elif ir["nil"]:
        # Rule TAF-3 allows no period in a NIL report.
        note_unread(ir, f"{valid_from}/{valid_to}")
    else:
        ir["valid_from_day"], ir["valid_from_hour"] = int(valid_from[0:2]), int(valid_from[2:4])
        ir["valid_to_day"], ir["valid_to_hour"] = int(valid_to[0:2]), int(valid_to[2:4])
    for text in (remarks, rest):
        note_unread(ir, text)
    if empty:
        return ir

    # The temperatures can follow the last change group, but they belong to the whole TAF.
    reader = TacReader(report)
    temperatures = parse_temperatures(ir, reader)
    if temperatures:
        ir["temperatures"] = temperatures
    report = reader.text.replace(READ, " ")
    first_change = re.search(rf"\b{CHANGE_TOKEN}\b", report)
    split_at = len(report) if first_change is None else first_change.start()
    _parse_base_forecast(ir, report[:split_at])
    change_body = report[split_at:]

    # Australian and New Zealand groups that IWXXM cannot hold, scanned on the full body with RMK.
    national_tokens: list[str] = []
    if (taf3 := _TAF3_MARKER.search(body)) is not None:
        national_tokens.append(taf3.group(0))
    if _NZ_2000FT_WIND.search(body):
        national_tokens.append("2000FT WIND")
    if (qnh := _NZ_QNH_MNM_MAX.search(body)) is not None:
        national_tokens.append(f"QNH MNM {int(qnh.group('mnm'))} MAX {int(qnh.group('max'))}")
    if national_tokens:
        ir["national_remark_tokens"] = national_tokens

    changes = parse_change_groups(ir, change_body)
    if changes:
        ir["change_forecasts"] = changes
        inter_tokens = [c["tac_change_indicator"] for c in changes if c.get("tac_change_indicator") == "INTER"]
        if inter_tokens:
            ir.setdefault("national_remark_tokens", []).extend(inter_tokens)

    return ir


def _split_first_report(body: str) -> tuple[str, str, str]:
    """
    Split the forecast from its remarks and from a report that follows it.

    Parameters
    ----------
    body : str
        Text after the TAF header.

    Returns
    -------
    tuple[str, str, str]
        Forecast, remarks, and the text after the end of the report.
    """
    end = _REPORT_END.search(body)
    report, rest = (body, "") if end is None else (body[: end.start()], body[end.start() :])
    remarks = _REMARKS.search(report)
    if remarks is None:
        return report, "", re.sub(r"\bNNNN\b", "", rest)
    return report[: remarks.start()], report[remarks.start() :], re.sub(r"\bNNNN\b", "", rest)


def _parse_base_forecast(ir: dict[str, Any], text: str) -> None:
    """
    Read the base forecast, with the national groups that IWXXM cannot hold.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed TAF that receives the fields.
    text : str
        Text before the first change group.
    """
    reader = TacReader(text)
    # A shear group holds a wind, so read it before the surface wind.
    for key, pattern in (("ca_only_text", _NCLWS), ("ca_only_text", _ICE_CRYSTALS), ("us_only_text", _ALT_INHG)):
        group = reader.take(pattern)
        if group is not None:
            ir.setdefault(key, []).append(group.group())
    ir.update(parse_forecast_body(reader))
    note_unread(ir, reader)


def _parse_empty_report(ir: dict[str, Any], report: str, *, has_period: bool) -> bool:
    """
    Read a TAF that is only ``NIL`` or ``CNL``.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed TAF header that receives the flag.
    report : str
        Forecast text.
    has_period : bool
        Whether the header gives a period. Without one the TAF can only be ``NIL``.

    Returns
    -------
    bool
        Whether the report holds no forecast.
    """
    for key, pattern in (("nil", _NIL), ("cancel", _CNL)):
        reader = TacReader(report)
        found = pattern.match(report.lstrip()) if has_period else _NIL.search(report)
        ir[key] = found is not None
        if found is not None:
            reader.take(pattern)
            note_unread(ir, reader)
            return True
    return False


__all__ = ["parse_taf"]
