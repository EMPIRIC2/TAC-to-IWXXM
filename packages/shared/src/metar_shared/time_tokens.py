"""Issue/observation clock token shapes (``ddhhmmZ``).

Detect truncated or malformed time tokens without inventing corrected digits.
Belize tester case: ``15055Z`` (five digits) vs valid ``151055Z``.

[Corpus: product §F15/F20] [Corpus: domain] Shared by tac-validate + tac2iwxxm (F14 convert-only).
"""

from __future__ import annotations

import re
from typing import Literal, NamedTuple

TimeTokenKind = Literal["ok", "truncated", "missing_z", "overlong", "invalid"]

_COMPLETE_Z = re.compile(r"^\d{6}Z$")
_TRUNCATED_Z = re.compile(r"^\d{1,5}Z$")
_OVERLONG_Z = re.compile(r"^\d{7,}Z$")
_DIGITS_ONLY = re.compile(r"^\d{5,6}$")

_TAF_HEADER_SKIP = frozenset({"TAF", "AMD", "COR"})


class IncompleteTimeHit(NamedTuple):
    """One incomplete or malformed ``ddhhmmZ``-shaped token.

    Attributes
    ----------
    token:
        The raw TAC group that failed the complete clock shape.
    kind:
        Failure kind (``truncated``, ``missing_z``, ``overlong``, or ``invalid``).
    start:
        Absolute start offset of ``token`` in the original TAC string.
    end:
        Absolute end offset of ``token`` in the original TAC string.
    """

    token: str
    kind: TimeTokenKind
    start: int
    end: int


def classify_issue_time_token(token: str) -> TimeTokenKind | None:
    """
    Classify a single header clock token.

    Parameters
    ----------
    token:
        One TAC group (no spaces).

    Returns
    -------
    TimeTokenKind or None
        ``ok`` for ``ddhhmmZ``; a failure kind for truncated / missing-Z /
        overlong / invalid Z forms; ``None`` when the token is not time-shaped
        (e.g. a validity ``ddhh/ddhh`` group).
    """
    upper = token.upper()
    if _COMPLETE_Z.fullmatch(upper):
        return "ok"
    if _TRUNCATED_Z.fullmatch(upper):
        return "truncated"
    if _OVERLONG_Z.fullmatch(upper):
        return "overlong"
    if _DIGITS_ONLY.fullmatch(upper):
        return "missing_z"
    if upper.endswith("Z"):
        body = upper[:-1]
        # Botched clock (digits mixed with letters), not bare ICAO like MZBZ.
        if body and any(ch.isdigit() for ch in body) and not body.isdigit():
            return "invalid"
    return None


def incomplete_issue_time_message(token: str, *, kind: TimeTokenKind) -> str:
    """
    Plain-language operator message for an incomplete issue-time token.

    Does not suggest a repaired digit string as authoritative output — only the
    required ``ddhhmmZ`` shape.

    Parameters
    ----------
    token:
        The incomplete or malformed issue-time group.
    kind:
        Classification from :func:`classify_issue_time_token`.

    Returns
    -------
    str
        Operator-facing message that never embeds an invented corrected clock.
    """
    if kind == "missing_z":
        return (
            f"This TAF issue time {token!r} is incomplete (missing trailing Z). "
            "Use ddhhmmZ (six digits plus Z). Conversion will not invent the missing character."
        )
    if kind == "overlong":
        return (
            f"This TAF issue time {token!r} has the wrong length. "
            "Use ddhhmmZ (exactly six digits plus Z). Conversion will not rewrite the token."
        )
    if kind == "invalid":
        return (
            f"This TAF issue time {token!r} is not a valid ddhhmmZ clock group. "
            "Correct the issue time. Conversion will not invent digits."
        )
    # truncated (default) and any other non-ok kind
    return (
        f"This TAF issue time {token!r} is incomplete. "
        "Use ddhhmmZ (six digits plus Z). Conversion will not invent the missing digit."
    )


def find_taf_issue_time_hit(
    tokens: list[str], *, core: str, body_start: int
) -> IncompleteTimeHit | None:
    """
    Locate the TAF issue-time token after the station designator.

    Parameters
    ----------
    tokens:
        Uppercased TAC body tokens (no ``=``).
    core:
        Uppercased TAC body used for span offsets.
    body_start:
        Absolute offset of ``core`` in the original TAC string.

    Returns
    -------
    IncompleteTimeHit or None
        Hit when the issue-time slot is present but not ``ddhhmmZ``; ``None``
        when the slot is absent (caller may emit ``MISSING_ISSUE_TIME``) or ok.
    """
    station_idx: int | None = None
    for i, tok in enumerate(tokens):
        if tok in _TAF_HEADER_SKIP:
            continue
        if re.fullmatch(r"[A-Z][A-Z0-9]{3}", tok) and tok not in {"CAVOK"}:
            station_idx = i
            break
    if station_idx is None:
        return None
    if station_idx + 1 >= len(tokens):
        return None
    candidate = tokens[station_idx + 1]
    kind = classify_issue_time_token(candidate)
    if kind is None or kind == "ok":
        return None
    # Span in core (first occurrence of the candidate after the station).
    station = tokens[station_idx]
    station_at = core.find(station)
    search_from = station_at + len(station) if station_at >= 0 else 0
    rel = core.find(candidate, search_from)
    if rel < 0:
        rel = core.find(candidate)
    if rel < 0:
        start, end = body_start, body_start + len(core)
    else:
        start, end = body_start + rel, body_start + rel + len(candidate)
    return IncompleteTimeHit(token=candidate, kind=kind, start=start, end=end)


def is_incomplete_issue_time_message(message: str) -> bool:
    """True when ``message`` is an incomplete-issue-time operator string.

    Parameters
    ----------
    message:
        Candidate diagnostic or convert message text.

    Returns
    -------
    bool
        ``True`` when the text names an incomplete issue time.
    """
    lower = message.lower()
    return "incomplete" in lower and "issue time" in lower
