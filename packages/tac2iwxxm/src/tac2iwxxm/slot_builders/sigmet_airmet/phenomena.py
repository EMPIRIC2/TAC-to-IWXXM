"""Find the phenomenon of a hazard."""

from __future__ import annotations

import re
from functools import cache

from tac2iwxxm.slot_builders.sigmet_airmet.patterns import AIR_PHENOMENA, SIG_PHENOMENA
from tac2iwxxm.unread_text import TacReader


def detect_phenomenon(body: str, table: tuple[tuple[str, str], ...]) -> str | None:
    """
    Return the code of the phenomenon that comes first in the text, or ``None`` when there is none.

    Parameters
    ----------
    body : str
        Hazard body text.

    table : tuple[tuple[str, str], ...]
        Needle → IR code pairs, longest / most specific first.

    Returns
    -------
    str | None
        Matched IR phenomenon code, or ``None`` (do not invent ``TS``).
    """
    found = [(match.start(), code) for needle, code in table if (match := phenomenon_pattern(needle).search(body))]
    # Of two needles at one place the first in the table is the most specific.
    return min(found, key=lambda item: item[0])[1] if found else None


@cache
def phenomenon_pattern(needle: str) -> re.Pattern[str]:
    """
    Pattern of a phenomenon as whole words, so ``VA`` is not found in ``RIVADAVIA``.

    Parameters
    ----------
    needle : str
        Phenomenon text such as ``SEV TURB``.

    Returns
    -------
    re.Pattern[str]
        Pattern that allows any spacing.
    """
    return re.compile(rf"(?<!\w){r'\s+'.join(map(re.escape, needle.split()))}(?!\w)", re.IGNORECASE)


def take_phenomenon(reader: TacReader, phenomenon: str | None) -> None:
    """
    Mark the name of the phenomenon as read, so only a second phenomenon is left over.

    Parameters
    ----------
    reader : TacReader
        SIGMET or AIRMET body text.
    phenomenon : str | None
        Phenomenon code of the report. ``TC`` and ``VA`` are read with their own groups.
    """
    for needle, code in (*SIG_PHENOMENA, *AIR_PHENOMENA):
        if code == phenomenon and code not in {"TC", "VA"}:
            reader.take_all(phenomenon_pattern(needle))


__all__ = ["detect_phenomenon", "phenomenon_pattern", "take_phenomenon"]
