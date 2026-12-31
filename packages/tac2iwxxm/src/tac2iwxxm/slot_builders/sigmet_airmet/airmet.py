"""Read an AIRMET."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.slot_builders.sigmet_airmet.airmet_areas import (
    airmet_area_ir,
    apply_airmet_area_to_ir,
    split_airmet_areas,
)
from tac2iwxxm.slot_builders.sigmet_airmet.canadian_gfa import without_ca_gfa_text
from tac2iwxxm.slot_builders.sigmet_airmet.cancellation import split_report
from tac2iwxxm.slot_builders.sigmet_airmet.conus_airmet import (
    parse_airmet_outlook,
    parse_conus_airmet_heading,
    split_airmet_main_and_outlook,
    split_frzlvl_section,
)
from tac2iwxxm.slot_builders.sigmet_airmet.hazard import collect_unread, read_hazard
from tac2iwxxm.slot_builders.sigmet_airmet.heading import normalize_text, parse_sequence_token
from tac2iwxxm.slot_builders.sigmet_airmet.patterns import AHL_PREFIX, AIR_PHENOMENA
from tac2iwxxm.slot_builders.sigmet_airmet.phenomena import detect_phenomenon
from tac2iwxxm.slot_builders.sigmet_airmet.validity import parse_valid, require_ordered_valid_period
from tac2iwxxm.slot_builders.sigmet_body import flight_information_region_name, without_usage_marker

_AIRMET = re.compile(
    r"^(?P<fir>[A-Z]{4})\s+AIRMET\s+"
    r"(?P<seq>(?:[A-Z]+\s+\d+|[A-Z]?\d+))\s+VALID\s+"
    r"(?P<from>\d{6})/(?P<to>\d{6})\s+(?P<mwo>[A-Z]{4})\s*-\s*(?P<body>.*)$",
    re.DOTALL | re.IGNORECASE,
)


def parse_airmet(tac: str, *, product: str = "AIRMET") -> dict[str, Any]:
    """
    Parse an AIRMET TAC into IR.

    Parameters
    ----------
    tac : str
        AIRMET TAC text.

    product : str, optional
        Expected ``AIRMET``.

    Returns
    -------
    dict
        Intermediate representation.
    """
    if product.upper() != "AIRMET":
        raise ValueError(f"product mismatch: expected AIRMET, found {product}")

    raw_in = tac.strip()
    ahl_tt: str | None = None
    ahl_match = AHL_PREFIX.match(raw_in)
    body_tac = raw_in
    if ahl_match is not None:
        ahl_tt = ahl_match.group("tt").upper()
        body_tac = raw_in[ahl_match.end() :]

    text = normalize_text(body_tac)
    conus = parse_conus_airmet_heading(text)
    if conus is not None:
        body = conus.pop("body")
        header_unread = conus.pop("left_out")
        ir: dict[str, Any] = {
            "ir_version": 1,
            "product": "AIRMET",
            "raw": text,
            **conus,
        }
    else:
        unmarked, no_weather = without_usage_marker(text)
        match = _AIRMET.match(unmarked)
        if match is None:
            raise ValueError("unable to parse AIRMET header")

        body, second_report = split_report(match.group("body"))
        header_unread = [second_report]
        from_d, from_h, from_m = parse_valid(match.group("from"))
        to_d, to_h, to_m = parse_valid(match.group("to"))
        require_ordered_valid_period(from_d, from_h, from_m, to_d, to_h, to_m, product="AIRMET")
        seq_num, seq_label = parse_sequence_token(match.group("seq"))
        phenomenon = detect_phenomenon(body, AIR_PHENOMENA)
        ir = {
            "ir_version": 1,
            "product": "AIRMET",
            "fir": match.group("fir").upper(),
            "mwo": match.group("mwo").upper(),
            "sequence": seq_num,
            "valid_from_day": from_d,
            "valid_from_hour": from_h,
            "valid_from_minute": from_m,
            "valid_to_day": to_d,
            "valid_to_hour": to_h,
            "valid_to_minute": to_m,
            "fir_name": flight_information_region_name(body, match.group("fir"), watch_office=match.group("mwo")),
            "raw": text,
        }
        if phenomenon is not None:
            ir["phenomenon"] = phenomenon
        if no_weather:
            ir["no_weather"] = True
        if seq_label != str(seq_num):
            ir["sequence_label"] = seq_label
    main_body, outlook_body = split_airmet_main_and_outlook(body)
    hazard_body, frzlvl_from_main = split_frzlvl_section(main_body)
    frzlvl_body = frzlvl_from_main
    if outlook_body is not None:
        outlook_hazard, frzlvl_from_outlook = split_frzlvl_section(outlook_body)
        if frzlvl_from_outlook is not None:
            frzlvl_body = frzlvl_from_outlook
            outlook_body = outlook_hazard
    if ahl_match is not None:
        ir["ahl_tt"] = ahl_tt
        ir["issue_day"] = int(ahl_match.group("yygggg")[:2])
    hazard_body, ir["ca_only_text"] = without_ca_gfa_text(hazard_body)
    area_segments = split_airmet_areas(hazard_body)
    default_phenomenon = ir.get("phenomenon")
    default_phenomenon_s = str(default_phenomenon) if default_phenomenon is not None else None
    if len(area_segments) > 1:
        areas = [airmet_area_ir(segment, default_phenomenon=default_phenomenon_s) for segment in area_segments]
        ir["areas"] = areas
        apply_airmet_area_to_ir(ir, areas[0])
    else:
        read_hazard(ir, hazard_body)
    us_only_text: list[str] = ir.setdefault("us_only_text", [])
    if frzlvl_body is not None:
        us_only_text.append(frzlvl_body)
    if outlook_body is not None:
        if default_phenomenon_s is None:
            raise ValueError("AIRMET body missing phenomenon")
        ir["outlook"] = parse_airmet_outlook(outlook_body, default_phenomenon=default_phenomenon_s)
        us_only_text.append(outlook_body)
    if not any(ir.get(key) for key in ("cancel", "phenomenon", "no_weather")):
        raise ValueError("AIRMET body missing phenomenon")
    collect_unread(ir, header=header_unread)
    return ir


__all__ = ["parse_airmet"]
