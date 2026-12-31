"""Translate one live map report to IWXXM."""

from __future__ import annotations

import importlib
import os
from collections.abc import Callable
from datetime import UTC, datetime

convert_mod = importlib.import_module("tac2iwxxm.convert")

type Translate = Callable[[str, str], tuple[str | None, list[str]]]


def import_limit() -> int:
    """How many reports one tick may translate.

    Returns
    -------
    int
        ``LIVE_MAP_IMPORT_LIMIT``, or 40. Values below 1 become 1.

    Examples
    --------
    >>> import_limit() >= 1
    True
    """
    raw = os.getenv("LIVE_MAP_IMPORT_LIMIT", "40") or "40"
    try:
        value = int(raw)
    except ValueError:
        return 40
    return max(1, value)


def translate_report(tac: str, product: str) -> tuple[str | None, list[str]]:
    """Translate one stored report. A failure keeps the TAC and records a note.

    Parameters
    ----------
    tac : str
        Raw report.
    product : str
        Layer id.

    Returns
    -------
    tuple[str | None, list[str]]
        XML and an empty issue list, or no XML and a failure note.

    Examples
    --------
    >>> translate_report(tac="not a report", product="metar")
    (None, ['Translation failed.'])
    """
    wire = {
        "metar": "METAR",
        "speci": "SPECI",
        "taf": "TAF",
        "airmet": "AIRMET",
        "sigmet": "SIGMET",
        "vaa": "VAA",
        "tca": "TCA",
        "vona": "VONA",
    }
    try:
        result = convert_mod.convert(
            tac,
            product=wire.get(product, "METAR"),
            bulletin_date=datetime.now(UTC).date().isoformat(),
        )
    except Exception:
        return None, ["Translation failed."]
    if not result.ok or not result.xml:
        return None, ["Translation failed."]
    return result.xml, []
