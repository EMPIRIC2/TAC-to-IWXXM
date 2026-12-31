"""Take the graphical forecast text out of a Canadian AIRMET."""

from __future__ import annotations

import re

from tac2iwxxm.slot_builders.sigmet_airmet.phenomena import phenomenon_pattern

_CA_GFA_PHENOMENA = (
    "FRQ TCU ISOL TSGR",
    "FRQ TCU ISOL TS",
    "OCNL TCU ISOL TSGR",
    "OCNL TCU ISOL TS",
    "SFC VIS AND OVC CLD",
    "SFC VIS AND BKN CLD",
)


_GFA_CHART = re.compile(r"\bRMK\s+GFACN\d+\b", re.IGNORECASE)
_GFA_SFC_VIS_SM = re.compile(r"\b\d{1,2}SM\b")
_GFA_SFC_VIS_M = re.compile(r"\b\d{4}M\b")
_GFA_CLOUD_BASE = re.compile(r"\b(?:BKN|OVC)\d{3}\b")


def without_ca_gfa_text(body: str) -> tuple[str, list[str]]:
    """
    Take out the Canadian graphical area forecast text, which IWXXM cannot hold.

    Parameters
    ----------
    body : str
        AIRMET hazard text.

    Returns
    -------
    tuple[str, list[str]]
        Body without that text, and the text taken out.
    """
    patterns = [_GFA_CHART]
    if any(needle in body.upper() for needle in _CA_GFA_PHENOMENA):
        patterns += [phenomenon_pattern(needle) for needle in _CA_GFA_PHENOMENA]
        patterns += [_GFA_SFC_VIS_SM, _GFA_SFC_VIS_M, _GFA_CLOUD_BASE]
    taken: list[str] = []
    for pattern in patterns:
        match = pattern.search(body)
        if match is not None:
            taken.append(match.group(0))
            body = f"{body[: match.start()]} {body[match.end() :]}"
    return body, taken


__all__ = ["without_ca_gfa_text"]
