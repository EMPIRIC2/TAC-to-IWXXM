"""Read a volcanic ash advisory."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.slot_builders.vaa_tca.ash_times import read_ash_forecasts, read_observation
from tac2iwxxm.slot_builders.vaa_tca.fields import check_status, clean_text, left_over, nil_reason, split_fields
from tac2iwxxm.slot_builders.vaa_tca.patterns import PSN
from tac2iwxxm.slot_builders.vaa_tca.positions import read_lat_lon
from tac2iwxxm.slot_builders.vaa_tca.times import next_advisory, parse_dtg

_ERUPTION_AT = re.compile(
    r"ERUPTION\s+AT\s+(?P<dtg>\d{8}/\d{4}Z)\s*(?P<rest>.*)$",
    re.IGNORECASE,
)


_VAA_LABELS = frozenset(
    {
        "STATUS",
        "DTG",
        "VAAC",
        "VOLCANO",
        "PSN",
        "AREA",
        "SOURCE ELEV",
        "SUMMIT ELEV",
        "ADVISORY NR",
        "INFO SOURCE",
        "ERUPTION DETAILS",
        "OBS VA DTG",
        "OBS VA CLD",
        "EST VA DTG",
        "EST VA CLD",
        "RMK",
        "NXT ADVISORY",
    }
)


_ELEVATION = re.compile(r"(?P<value>-?\d+)\s*(?P<unit>M|FT)(?:\s+AMSL)?(?:\s*\([^)]*\))?(?:\s+AMSL)?")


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
    return parse_dtg(m.group("dtg")), m.group("rest").strip()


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
    fields = split_fields(text, known=_VAA_LABELS, unread=unread)
    dtg = fields.get("DTG")
    issue = parse_dtg(dtg or "") if dtg else None
    if issue is None:
        raise ValueError("unable to parse VAA DTG")
    check_status(fields, unread)

    psn = read_lat_lon(fields.get("PSN", ""))
    psn_nil = None
    if psn is None and "PSN" in fields:
        psn_nil = nil_reason(fields["PSN"])
        if psn_nil is None:
            psn_nil = "missing"
            unread.append({"label": "PSN", "text": clean_text(fields["PSN"])})
    elif psn and (left_psn := left_over(fields["PSN"], PSN)):
        unread.append({"label": "PSN", "text": left_psn})

    # SOURCE ELEV is the 2025 template name; earlier templates write SUMMIT ELEV.
    elev_label = "SOURCE ELEV" if "SOURCE ELEV" in fields else "SUMMIT ELEV"
    elev = clean_text(fields.get(elev_label, "")).upper()
    elev_match = _ELEVATION.fullmatch(elev)
    elev_value = int(elev_match.group("value")) if elev_match else None
    elev_unit = elev_match.group("unit") if elev_match else None
    elev_nil = None
    if elev_match is None and elev_label in fields:
        elev_nil = nil_reason(elev)
        if elev_nil is None:
            elev_nil = "missing"
            unread.append({"label": elev_label, "text": elev})

    eruption_date, eruption_details = _parse_eruption(fields.get("ERUPTION DETAILS", ""))

    observation = read_observation(fields, issue_iso=issue, unread=unread)
    forecasts = read_ash_forecasts(fields, issue_iso=issue, observed_iso=observation["observation_time"], unread=unread)

    remarks = " ".join(fields.get("RMK", "").split())
    remarks_nil = not remarks or remarks.upper() == "NIL"

    next_adv = next_advisory(fields["NXT ADVISORY"], issue_iso=issue) if "NXT ADVISORY" in fields else {"read": True}
    if not next_adv["read"]:
        unread.append({"label": "NXT ADVISORY", "text": clean_text(fields["NXT ADVISORY"])})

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
        "area_nil_reason": nil_reason(fields.get("AREA", "")),
        "advisory_number_nil_reason": nil_reason(fields.get("ADVISORY NR", "")),
        "information_source_nil_reason": nil_reason(fields.get("INFO SOURCE", "")),
        "eruption_details_nil_reason": nil_reason(eruption_details),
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


__all__ = ["parse_vaa"]
