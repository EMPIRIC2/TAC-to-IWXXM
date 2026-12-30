"""Hazards, status words and visibility causes that are not in their WMO list.

The user may type such a value, so the finding is a warning.
"""

from __future__ import annotations

import re

from tac_validate import membership
from tac_validate.models import Issue
from tac_validate.value_bounds.spans import Part

_WORD = r"(?!(?:FIR|UIR|CTA|OBS|FCST|WI|AT|ENTIRE|[NSEW]{1,3}\s+OF)\b)[A-Z][A-Z_]+"
# From the airspace to the first word that starts the next group. Ash, cyclone
# and cancelled reports have a name or a number in this place.
_HAZARD = re.compile(
    rf"\b(?:FIR|UIR|CTA)\s+(?!(?:VA|TC|CNL|NIL)\b)(?P<words>{_WORD}(?:\s+{_WORD})*(?:\s*\([A-Z]+\))?)"
    r"(?=\s+(?:OBS|FCST|WI|AT|ENTIRE|[NSEW]{1,3}\s+OF|\d)\b)"
)
_CAUSE = re.compile(r"\bSFC VIS\s+\d+M\s*\(([A-Z]+)\)")
# Hazards with a figure: the word that stands between the figure and the area.
_AFTER_FIGURE = re.compile(
    rf"\b(?:SFC (?:WIND|VIS)|(?:BKN|OVC) CLD)\s+\d\S+(?:\s*\([A-Z]+\))?\s+({_WORD})"
    r"(?=\s+(?:WI|AT|ENTIRE|[NSEW]{1,3}\s+OF)\b)"
)
_STATUS = re.compile(r"\b(?:OBS|FCST)\b")
_FAMILY = {"SIGMET": "sigwx_phenomena", "AIRMET": "airwx_phenomena"}


def _unlisted_span(part: Part, product: str) -> tuple[int, int] | None:
    """
    Find the words between the airspace and the next group that are in no list.

    Parameters
    ----------
    part : Part
        Report.
    product : str
        ``SIGMET`` or ``AIRMET``.

    Returns
    -------
    tuple[int, int] | None
        Place of the words after a listed hazard, else of the full text. None
        when the text is a listed hazard.
    """
    match = _HAZARD.search(part.text)
    if match is None:
        return None
    start, end = match.span("words")
    for word in reversed(list(re.finditer(r"\S+", match["words"]))):
        hazard = re.sub(r"[()]", " ", match["words"][: word.end()])
        if membership.is_member_normalized(_FAMILY[product], " ".join(hazard.split())):
            rest = match["words"][word.end() :]
            return (end - len(rest.lstrip()), end) if rest.strip() else None
    return start, end


def _typed_after_figure(text: str) -> list[re.Match[str]]:
    """
    Find a typed status after a figure; some reports give the cause there without brackets.

    Parameters
    ----------
    text : str
        Report in capital letters.

    Returns
    -------
    list[re.Match[str]]
        Matches with the word as group 1.
    """
    causes = membership.load_membership_sets()["visibility_causes"]
    return [word for word in _AFTER_FIGURE.finditer(text) if word[1] not in causes]


def has_typed_status(tac_text: str, product: str) -> bool:
    """
    Tell whether another word stands in the place of ``OBS`` or ``FCST``.

    Parameters
    ----------
    tac_text : str
        One report.
    product : str
        ``SIGMET`` or ``AIRMET``.

    Returns
    -------
    bool
        True when a hazard is followed by a word that is not a status.

    Examples
    --------
    >>> has_typed_status("TTZP PIARCO FIR SEV TURB EXP WI N1200 W06000", "SIGMET")
    True
    >>> has_typed_status("TTZP PIARCO FIR SEV TURB WI N1200 W06000", "SIGMET")
    False
    """
    text = tac_text.upper()
    if _typed_after_figure(text):
        return True
    match, span = _HAZARD.search(text), _unlisted_span(Part(text, 0), product)
    return match is not None and span is not None and span[0] > match.start("words") and not _STATUS.search(text)


def check_listed_values(part: Part, product: str) -> list[Issue]:
    """
    Mark a hazard, a status or a visibility cause that is not in its list.

    Parameters
    ----------
    part : Part
        Report.
    product : str
        ``SIGMET`` or ``AIRMET``.

    Returns
    -------
    list[Issue]
        Findings.
    """
    issues = [
        part.issue("VALUE_NOT_LISTED", cause, 1)
        for cause in _CAUSE.finditer(part.text)
        if not membership.is_member("visibility_causes", cause[1])
    ]
    issues += [part.issue("VALUE_NOT_LISTED", word, 1) for word in _typed_after_figure(part.text)]
    span = _unlisted_span(part, product)
    if span is not None:
        issues.append(part.mark("VALUE_NOT_LISTED", *span))
    return issues


__all__ = ["check_listed_values", "has_typed_status"]
