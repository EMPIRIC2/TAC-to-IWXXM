"""Read the highest and lowest temperatures."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.slot_builders.taf.times import taf_day_hour_stamp
from tac2iwxxm.unread_text import TacReader

_MAX_TEMPERATURE_PAIRS = 2
_TX = re.compile(r"\bTX(?P<value>M?\d{2})/(?P<ddhh>\d{4})Z?\b")
_TN = re.compile(r"\bTN(?P<value>M?\d{2})/(?P<ddhh>\d{4})Z?\b")


def parse_temperatures(ir: dict[str, Any], reader: TacReader) -> list[dict[str, Any]]:
    """
    Read the ``TX`` and ``TN`` groups, which the schema holds as at most two pairs.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed TAF header.
    reader : TacReader
        Text of the whole forecast, because the groups can follow the last change group.

    Returns
    -------
    list[dict[str, Any]]
        Pairs of maximum and minimum. A maximum with no minimum stays unread.
    """
    highs = list(_TX.finditer(reader.text))
    lows = list(_TN.finditer(reader.text))
    pairs: list[dict[str, Any]] = []
    if highs and lows:
        # The WMO guidance repeats the single value when the numbers of groups differ.
        count = min(max(len(highs), len(lows)), _MAX_TEMPERATURE_PAIRS)
        chosen = [(highs[min(n, len(highs) - 1)], lows[min(n, len(lows) - 1)]) for n in range(count)]
        for high, low in chosen:
            pairs.append(
                {
                    "max_c": int(high.group("value").replace("M", "-")),
                    "max_time": taf_day_hour_stamp(ir, high.group("ddhh")),
                    "min_c": int(low.group("value").replace("M", "-")),
                    "min_time": taf_day_hour_stamp(ir, low.group("ddhh")),
                }
            )
            reader.mark(*high.span())
            reader.mark(*low.span())
    return pairs


__all__ = ["parse_temperatures"]
