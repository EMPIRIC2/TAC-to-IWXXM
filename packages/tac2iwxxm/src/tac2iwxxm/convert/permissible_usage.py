"""Mark the IWXXM of a test or exercise bulletin as non-operational."""

from __future__ import annotations

import re
from xml.sax.saxutils import escape

from tac2iwxxm.slot_builders.sigmet_body import usage_marker

_OPERATIONAL = 'permissibleUsage="OPERATIONAL"'
_STATUS_TEST = re.compile(r"(?im)^\s*STATUS:\s*TEST\s*$")
_THIS_IS_A_TEST = re.compile(pattern=r"THIS IS A TEST", flags=re.IGNORECASE)
_EXERCISE_WORD = re.compile(pattern=r"\bEXER(?:CISE)?\b", flags=re.IGNORECASE)
_RMK_LINE = re.compile(pattern=r"RMK\s*:\s*(.*)$", flags=re.IGNORECASE)
_NEXT_FIELD = re.compile(r"^[A-Z0-9 /+]{2,}:")


def _remark_text(tac: str) -> str | None:
    """
    Return the RMK field with wrapped lines joined, or None when it is absent.

    Parameters
    ----------
    tac : str
        Original TAC text.

    Returns
    -------
    str | None
        Remark text, or None when the bulletin has no RMK field.
    """
    chunks: list[str] = []
    capturing = False
    for raw in tac.splitlines():
        line = raw.strip()
        if not line:
            continue
        remark = _RMK_LINE.match(line)
        if remark is not None:
            capturing = True
            chunks.append(remark.group(1).strip())
            continue
        if capturing:
            if _NEXT_FIELD.match(line):
                break
            chunks.append(line)
    text = " ".join(chunks).strip()
    return text or None


def _permissible_usage_attrs(tac: str) -> str:
    """
    Return the permissible-usage attributes for an explicit test or exercise marker.

    Parameters
    ----------
    tac : str
        Original TAC text.

    Returns
    -------
    str
        ``permissibleUsage="OPERATIONAL"``, or the non-operational attributes.
    """
    # Every marker has one of these words, and most reports have neither.
    upper = tac.upper()
    if "TEST" not in upper and "EXER" not in upper:
        return _OPERATIONAL
    marker = usage_marker(tac=tac)
    exercise = _EXERCISE_WORD.search(tac) is not None
    status_test = _STATUS_TEST.search(tac) is not None
    remark_test = _THIS_IS_A_TEST.search(tac) is not None
    if marker is None and not exercise and not status_test and not remark_test:
        return _OPERATIONAL
    reason = "EXERCISE" if exercise else "TEST"
    remark = _remark_text(tac=tac)
    if remark:
        note = remark
    elif marker is not None and " " in marker:
        note = marker
    elif exercise:
        note = "Exercise bulletin"
    else:
        note = "Test bulletin"
    safe_note = escape(data=note, entities={'"': "&quot;"})
    return (
        'permissibleUsage="NON-OPERATIONAL" '
        f'permissibleUsageReason="{reason}" '
        f'permissibleUsageSupplementary="{safe_note}"'
    )


def apply_permissible_usage(xml: str, tac: str) -> str:
    """
    Replace the operational usage attribute when the TAC has an explicit marker.

    Parameters
    ----------
    xml : str
        Convert document, or the document of a failed translation.

    tac : str
        Original TAC text.

    Returns
    -------
    str
        XML with usage attributes for a test or exercise, or the input XML.

    Examples
    --------
    >>> apply_permissible_usage(xml='<x permissibleUsage="OPERATIONAL"/>', tac="METAR YUDO 151200Z NIL=")
    '<x permissibleUsage="OPERATIONAL"/>'
    """
    attrs = _permissible_usage_attrs(tac=tac)
    if attrs == _OPERATIONAL:
        return xml
    return xml.replace(_OPERATIONAL, attrs, 1)


__all__ = ["apply_permissible_usage"]
