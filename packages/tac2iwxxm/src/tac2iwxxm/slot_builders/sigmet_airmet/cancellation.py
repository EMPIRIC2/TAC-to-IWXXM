"""Read a cancellation."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.slot_builders.sigmet_airmet.heading import parse_sequence_token
from tac2iwxxm.slot_builders.sigmet_airmet.validity import parse_valid
from tac2iwxxm.unread_text import TacReader

_CNL = re.compile(
    r"\bCNL\s+(?:SIGMET|AIRMET)\s+(?P<cnl_seq>(?:[A-Z]+\s+\d+|[A-Z]?\d+))\s+"
    r"(?:VALID\s+)?"
    r"(?P<cnl_from>\d{6})/(?P<cnl_to>\d{6})\b",
    re.IGNORECASE | re.DOTALL,
)


_CNL_INCOMPLETE = re.compile(
    r"\bCNL\s+(?:SIGMET|AIRMET)\s+(?:[A-Z]+\s+\d+|[A-Z]?\d+)\b",
    re.IGNORECASE,
)


_CNL_FIR_MOVED = re.compile(
    r"\b(?:VA\s+CLD\s+)?(?:AND|MOV)\s+TO\s+(?:FIR(?:\s+(?P<fir>[A-Z]{4}))?|(?P<fir_first>[A-Z]{4})\s+FIR)\b",
    re.IGNORECASE,
)


# A report ends at ``=``. When that is missing, the next heading ends it.
_REPORT_END = re.compile(
    r"=|\b[A-Z]{4}\d{2}\s+[A-Z]{4}\s+\d{6}\b|\b(?:[A-Z]{4}\s+)+(?:SIGMET|AIRMET)\s+(?:[A-Z]+\s+)?\w+\s+VALID\b",
    re.IGNORECASE,
)


def read_cancellation(ir: dict[str, Any], reader: TacReader) -> bool:
    """
    Read a cancellation into ``ir``.

    Parameters
    ----------
    ir : dict[str, Any]
        Hazard intermediate representation being filled.
    reader : TacReader
        Text after the header.

    Returns
    -------
    bool
        True when the report is a cancellation.
    """
    cnl = reader.take(_CNL)
    if cnl is None:
        if _CNL_INCOMPLETE.search(reader.text) is not None:
            raise ValueError("incomplete CNL: cancelled validity period required")
        return False
    ir["cancel"] = True
    cnl_seq, cnl_label = parse_sequence_token(cnl.group("cnl_seq"))
    ir["cancelled_sequence"] = cnl_seq
    if cnl_label != str(cnl_seq):
        ir["cancelled_sequence_label"] = cnl_label
    for edge in ("from", "to"):
        day, hour, minute = parse_valid(cnl.group(f"cnl_{edge}"))
        ir[f"cancelled_{edge}_day"], ir[f"cancelled_{edge}_hour"], ir[f"cancelled_{edge}_minute"] = day, hour, minute
    # FIR-moved cancel is VA-family (root VolcanicAshSIGMET); other CNL drop phenom.
    moved = reader.take(_CNL_FIR_MOVED)
    if moved is None:
        ir.pop("phenomenon", None)
        return True
    ir["phenomenon"] = "VA"
    ir["va_cnl_fir_moved"] = True
    fir = moved.group("fir") or moved.group("fir_first")
    if fir:
        ir["va_moved_to_fir"] = fir.upper()
    return True


def split_report(body: str) -> tuple[str, str]:
    """
    Split the body at the end of the first report, so a second report is not read as part of it.

    Parameters
    ----------
    body : str
        Text after the header.

    Returns
    -------
    tuple[str, str]
        Body of the first report, and any text after it.
    """
    end = _REPORT_END.search(body)
    if end is None:
        return body, ""
    return body[: end.start()], re.sub(r"\bNNNN\b", "", body[end.start() :]).strip(" =")


__all__ = ["read_cancellation", "split_report"]
