"""Read a tropical cyclone advisory."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.slot_builders.vaa_tca.cyclone_forecasts import read_cyclone_forecasts, surface_wind
from tac2iwxxm.slot_builders.vaa_tca.fields import check_status, clean_text, left_over, nil_reason, split_fields
from tac2iwxxm.slot_builders.vaa_tca.patterns import DAY_HHMM, DIR_DEG, PSN
from tac2iwxxm.slot_builders.vaa_tca.positions import read_lat_lon
from tac2iwxxm.slot_builders.vaa_tca.times import day_hhmm_to_iso, next_advisory, parse_dtg

_TCA_LABELS = frozenset(
    {
        "STATUS",
        "DTG",
        "TCAC",
        "TC",
        "ADVISORY NR",
        "OBS PSN",
        "CB",
        "MOV",
        "INTST CHANGE",
        "C",
        "MAX WIND",
        "RMK",
        "NXT MSG",
        "NXT ADVISORY",
    }
)


_PRESSURE = re.compile(r"(\d+)\s*HPA")
_STNR = re.compile(r"\bSTNR\b", re.IGNORECASE)


_MOV_TCA = re.compile(
    r"(?P<dir>NNE|ENE|ESE|SSE|SSW|WSW|WNW|NNW|NE|SE|SW|NW|N|E|S|W)\s+"
    r"(?P<spd>\d+)\s*(?P<uom>KMH|KM/?H|KT|MPS)?",
    re.IGNORECASE,
)


_CB_WI = re.compile(
    r"WI\s+(?P<rad>\d+)\s*NM\s+OF\s+TC\s+CENTRE(?:\s+TOP\s+(?:(?P<side>ABV|BLW)\s+)?FL(?P<fl>\d+))?",
    re.IGNORECASE,
)


_INTST_MAP = {
    "INTSF": "INTENSIFY",
    "WKN": "WEAKEN",
    "NC": "NO_CHANGE",
}


def parse_tca(tac: str, *, product: str = "TCA") -> dict[str, Any]:
    """
    Parse a Tropical Cyclone Advisory TAC into IR.

    Parameters
    ----------
    tac : str
        TCA TAC text.

    product : str, optional
        Expected ``TCA``.

    Returns
    -------
    dict[str, Any]
        A Tropical Cyclone Advisory TAC into IR.
    """
    if product.upper() != "TCA":
        raise ValueError(f"product mismatch: expected TCA, found {product}")

    text = tac.strip()
    if "TC ADVISORY" not in text.upper():
        raise ValueError("unable to parse TCA: missing TC ADVISORY header")

    unread: list[dict[str, str]] = []
    fields = split_fields(text, known=_TCA_LABELS, unread=unread)
    dtg = fields.get("DTG")
    issue = parse_dtg(dtg or "") if dtg else None
    if issue is None:
        raise ValueError("unable to parse TCA DTG")
    check_status(fields, unread)

    obs = fields.get("OBS PSN", "")
    psn = read_lat_lon(obs, ndigits=None)
    obs_time = day_hhmm_to_iso(obs, issue_iso=issue)
    if "OBS PSN" in fields and (psn is None or obs_time is None):
        unread.append({"label": "OBS PSN", "text": clean_text(obs)})
    elif left_psn := left_over(obs, DAY_HHMM, PSN):
        unread.append({"label": "OBS PSN", "text": left_psn})
    max_wind = surface_wind(fields.get("MAX WIND", ""))
    if "MAX WIND" in fields and not {"max_wind_mps", "max_wind_kt"} & max_wind.keys():
        unread.append({"label": "MAX WIND", "text": clean_text(fields["MAX WIND"])})
    pressure = clean_text(fields.get("C", "")).upper()
    pressure_m = _PRESSURE.search(pressure)
    left_pressure = left_over(pressure, _PRESSURE)
    if "C" in fields and (left_pressure or pressure_m is None):
        unread.append({"label": "C", "text": left_pressure})

    cb_raw = clean_text(fields.get("CB", ""))
    cb: dict[str, Any] | None = None
    if nil_reason(cb_raw):
        cb = {"nil": True}
    else:
        cb_m = _CB_WI.search(cb_raw)
        if "CB" in fields and (cb_m is None or cb_m.group(0) != cb_raw):
            unread.append({"label": "CB", "text": cb_raw})
        if cb_m:
            cb = {
                "radius_nm": int(cb_m.group("rad")),
                "upper_fl": int(cb_m.group("fl")) if cb_m.group("fl") else None,
                "top_side": (cb_m.group("side") or "").upper(),
            }

    mov_raw = clean_text(fields.get("MOV", ""))
    movement: dict[str, Any] | None = None
    mov_m = _MOV_TCA.fullmatch(mov_raw)
    if mov_m:
        uom_raw = (mov_m.group("uom") or "KMH").upper().replace("/", "")
        if uom_raw in {"KMH", "KMHR"}:
            speed_uom = "km/h"
        elif uom_raw == "KT":
            speed_uom = "[kn_i]"
        else:
            speed_uom = "m/s"
        movement = {
            "status": "MOVING",
            "direction_deg": DIR_DEG[mov_m.group("dir").upper()],
            "speed": int(mov_m.group("spd")),
            "speed_uom": speed_uom,
        }
    elif _STNR.search(mov_raw):
        movement = {"status": "STATIONARY"}
        if left_mov := left_over(mov_raw, _STNR):
            unread.append({"label": "MOV", "text": left_mov})
    elif "MOV" in fields:
        unread.append({"label": "MOV", "text": mov_raw})

    intst_raw = clean_text(fields.get("INTST CHANGE", "")).upper()
    intensity_change = _INTST_MAP.get(intst_raw)
    if "INTST CHANGE" in fields and intensity_change is None:
        unread.append({"label": "INTST CHANGE", "text": intst_raw})

    forecasts = read_cyclone_forecasts(fields, issue_iso=issue, unread=unread)

    remarks = " ".join(fields.get("RMK", "").split())
    remarks_nil = not remarks or remarks.upper() == "NIL"

    nxt_label = "NXT MSG" if "NXT MSG" in fields else "NXT ADVISORY"
    next_adv = next_advisory(fields[nxt_label], issue_iso=issue) if nxt_label in fields else {"read": True}
    if not next_adv["read"]:
        unread.append({"label": nxt_label, "text": clean_text(fields[nxt_label])})

    # The schema needs an intensity change from its own list. With another word the
    # file holds the TAC only; a line that cannot be read stays the first problem.
    if intst_raw and [line["label"] for line in unread] == ["INTST CHANGE"]:
        raise ValueError(f'TCA intensity change "{intst_raw}" is not INTSF, WKN or NC, so the IWXXM holds the TAC only')

    return {
        "ir_version": 1,
        "product": "TCA",
        "issue_time": issue,
        "tcac": fields.get("TCAC", "UNKNOWN"),
        "tc_name": fields.get("TC", "UNKNOWN"),
        "advisory_number": fields.get("ADVISORY NR", ""),
        "observation_time": obs_time,
        "lat": psn[0] if psn else None,
        "lon": psn[1] if psn else None,
        "cb": cb,
        "movement": movement,
        "intensity_change": intensity_change,
        "max_wind_mps": max_wind.get("max_wind_mps"),
        "max_wind_kt": max_wind.get("max_wind_kt"),
        "central_pressure_hpa": int(pressure_m.group(1)) if pressure_m else None,
        "forecasts": forecasts,
        "remarks": "" if remarks_nil else remarks,
        "remarks_nil": remarks_nil,
        "next_advisory_time": next_adv.get("time"),
        "next_advisory_before": next_adv.get("before", False),
        "next_advisory_nil": next_adv.get("nil_reason") == "inapplicable",
        "next_advisory_nil_reason": next_adv.get("nil_reason"),
        "unread_lines": unread,
        "movement_raw": mov_raw,
        "iwxxm_root": "TropicalCycloneAdvisory",
        "raw": text,
    }


__all__ = ["parse_tca"]
