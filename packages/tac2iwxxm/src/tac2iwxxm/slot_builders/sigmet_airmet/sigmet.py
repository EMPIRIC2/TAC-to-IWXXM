"""Read a SIGMET."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.slot_builders.sigmet_airmet.cancellation import split_report
from tac2iwxxm.slot_builders.sigmet_airmet.hazard import collect_unread, read_hazard
from tac2iwxxm.slot_builders.sigmet_airmet.heading import (
    normalize_text,
    parse_sequence_token,
    sigmet_region_indicator,
    strip_siga0_heading,
)
from tac2iwxxm.slot_builders.sigmet_airmet.patterns import AHL_PREFIX, SIG_PHENOMENA
from tac2iwxxm.slot_builders.sigmet_airmet.phenomena import detect_phenomenon
from tac2iwxxm.slot_builders.sigmet_airmet.us_sigmet import parse_convective_sigmet, parse_us_domestic_ws_sigmet
from tac2iwxxm.slot_builders.sigmet_airmet.validity import parse_valid, require_ordered_valid_period
from tac2iwxxm.slot_builders.sigmet_body import (
    flight_information_region_name,
    unwrap_wrapped_coordinates,
    without_cancellation_remark,
    without_usage_marker,
)

_SIGMET = re.compile(
    r"^(?:(?P<fir>[A-Z]{4})(?:\s+(?P<fir_extra>(?:[A-Z]{4}\s+)+))?\s*)?"
    r"SIGMET\s+"
    r"(?P<seq>(?:[A-Z]+\s+\d+|[A-Z]?\d+))\s+VALID\s+"
    r"(?P<from>\d{6})/(?P<to>\d{6})\s+(?P<mwo>[A-Z]{4})\s*-\s*(?P<body>.*)$",
    re.DOTALL | re.IGNORECASE,
)


# Trailing period after KT/KMH is common on US oceanic (KKCI) bulletins.
# Area cues that must produce geometry (or quarantine). OF-LINE / FIR-wide are separate.
_INCOMPLETE_AREA_CUE = re.compile(r"\b(?:WI|FROM|PSN)\b", re.IGNORECASE)


def parse_sigmet(tac: str, *, product: str = "SIGMET") -> dict[str, Any]:
    """
    Parse a SIGMET TAC into IR.

    Parameters
    ----------
    tac : str
        SIGMET TAC text.

    product : str, optional
        Expected ``SIGMET``.

    Returns
    -------
    dict
        Intermediate representation.
    """
    if product.upper() != "SIGMET":
        raise ValueError(f"product mismatch: expected SIGMET, found {product}")

    raw_in = tac.lstrip("\ufeff").lstrip()
    ahl_tt: str | None = None
    ahl_match = AHL_PREFIX.match(raw_in)
    body_tac = raw_in
    if ahl_match is not None:
        ahl_tt = ahl_match.group("tt").upper()
        body_tac = raw_in[ahl_match.end() :]

    body_tac = strip_siga0_heading(body_tac)
    body_tac = unwrap_wrapped_coordinates(body_tac)
    text = normalize_text(body_tac)
    issue_day: int | None = None
    issue_hour: int | None = None
    issue_minute: int | None = None
    if ahl_match is not None:
        yygggg = ahl_match.group("yygggg")
        issue_day = int(yygggg[:2])
        issue_hour = int(yygggg[2:4])
        issue_minute = int(yygggg[4:6])
    office = ahl_match.group("cccc") if ahl_match is not None else None
    conv = parse_convective_sigmet(text, issue_day=issue_day, office=office)
    if conv is not None:
        if ahl_tt is not None:
            conv["ahl_tt"] = ahl_tt
            conv["issue_day"] = issue_day
        return conv
    domestic = parse_us_domestic_ws_sigmet(
        text,
        issue_day=issue_day,
        issue_hour=issue_hour,
        issue_minute=issue_minute,
        office=office,
    )
    if domestic is not None:
        if ahl_tt is not None:
            domestic["ahl_tt"] = ahl_tt
            domestic["issue_day"] = issue_day
        return domestic
    unmarked, no_weather = without_usage_marker(text)
    match = _SIGMET.match(unmarked)
    if match is None:
        raise ValueError("unable to parse SIGMET header")

    report, second_report = split_report(match.group("body"))
    body = without_cancellation_remark(report)
    header_unread = [report[len(body) :].strip()]
    from_d, from_h, from_m = parse_valid(match.group("from"))
    to_d, to_h, to_m = parse_valid(match.group("to"))
    require_ordered_valid_period(from_d, from_h, from_m, to_d, to_h, to_m, product="SIGMET")
    seq_num, seq_label = parse_sequence_token(match.group("seq"))
    fir = sigmet_region_indicator(match, body)
    upper_body = body.upper()
    if "AMSWELL" in upper_body:
        fir_name = "AMSWELL FIR"
    elif "SHANLON" in upper_body:
        fir_name = "SHANLON FIR/UIR"
    elif "SHANWICK OCEANIC FIR" in upper_body:
        fir_name = "SHANWICK OCEANIC FIR"
    else:
        fir_name = flight_information_region_name(
            body,
            fir,
            watch_office=match.group("mwo"),
        )
    phenomenon = detect_phenomenon(body, SIG_PHENOMENA)
    ir: dict[str, Any] = {
        "ir_version": 1,
        "product": "SIGMET",
        "fir": fir,
        "mwo": match.group("mwo").upper(),
        "sequence": seq_num,
        "valid_from_day": from_d,
        "valid_from_hour": from_h,
        "valid_from_minute": from_m,
        "valid_to_day": to_d,
        "valid_to_hour": to_h,
        "valid_to_minute": to_m,
        "fir_name": fir_name,
        "raw": text,
    }
    if phenomenon is not None:
        ir["phenomenon"] = phenomenon
    if no_weather:
        ir["no_weather"] = True
    if seq_label != str(seq_num):
        ir["sequence_label"] = seq_label
    fir_extra = match.groupdict().get("fir_extra")
    extras = [p for p in (fir_extra or "").upper().split() if len(p) == 4]
    if extras:
        ir["additional_firs"] = extras
        header_unread.append(" ".join(extras))
    if ahl_tt is not None:
        ir["ahl_tt"] = ahl_tt
        ir["issue_day"] = issue_day
    read_hazard(ir, body)
    collect_unread(ir, header=[*header_unread, second_report])
    if not ir.get("cancel") and not ir.get("phenomenon") and not no_weather:
        # AirWx tokens such as MOD TURB belong on AIRMET; SigWx uses SEV TURB.
        if re.search(r"\bMOD\s+TURB\b", body, flags=re.IGNORECASE):
            raise ValueError(
                "SIGMET body missing phenomenon: moderate turbulence (MOD TURB) is "
                "not a SIGMET phenomenon — use SEV TURB on a SIGMET, or issue an AIRMET"
            )
        raise ValueError("SIGMET body missing phenomenon")
    # Fail closed when WI/FROM/PSN was stated but no geometry was built (CMO T033).
    # FIR-wide bodies, WI NONE/NIL stubs, and short OF-LINE stubs stay valid parse results.
    if (
        not ir.get("cancel")
        and ir.get("phenomenon")
        and not ir.get("geometry")
        and not ir.get("locations")
        and not ir.get("no_va_exp")
        and _INCOMPLETE_AREA_CUE.search(body) is not None
        and re.search(r"\bWI\s+(?:NONE|NIL)\b", body, flags=re.IGNORECASE) is None
    ):
        raise ValueError("SIGMET body missing location / geometry")
    # Content-selected IWXXM root under product=sigmet (E19-13 / F23 V2 / TC-EV029-004).
    # WC/WV AHL select family roots for CNL when the body omits phenomenon.
    # TropicalCycloneSIGMET-2 and -3 ask even a test for a cyclone and an analysis, so a test that
    # ends at its marker is a plain SIGMET.
    if ir.get("phenomenon") == "TC" or (ahl_tt == "WC" and not no_weather):
        ir["iwxxm_root"] = "TropicalCycloneSIGMET"
    elif (
        ir.get("phenomenon") == "VA"
        or ir.get("va_cnl_fir_moved")
        or (ahl_tt == "WV" and (ir.get("cancel") or no_weather))
    ):
        ir["iwxxm_root"] = "VolcanicAshSIGMET"
    return ir


__all__ = ["parse_sigmet"]
