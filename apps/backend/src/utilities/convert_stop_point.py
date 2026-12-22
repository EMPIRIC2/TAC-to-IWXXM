"""Place the first blocking convert finding on one TAC group.

A failed convert tells the operator where it stopped ("Group 2 of 8 ·
station identifier") and how to fix it. Groups are the space-separated
tokens of the report; the terminator ``=`` stays on its group.

[Corpus: api §POST /api/v1/convert] [Corpus: fr FR-085] (session brief TR-11)
"""

from __future__ import annotations

import re
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from typing import Protocol

from src.models.conversion_stop_point import ConvertStopPoint

_GROUP_RE = re.compile(r"\S+")
_BLOCKING = frozenset({"critical", "error"})

# Lint ``location`` (or convert ``layer``) -> plain group role.
_ROLES: dict[str, str] = {
    "identity": "report type",
    "header": "bulletin heading",
    "bulletin": "bulletin heading",
    "station": "station identifier",
    "airport_icao": "station identifier",
    "time": "observation time",
    "dtg": "issue time",
    "wind": "surface wind",
    "max_wind": "surface wind",
    "visibility": "visibility",
    "cavok": "visibility and cloud",
    "rvr": "runway visual range",
    "weather": "present weather",
    "recent": "recent weather",
    "cloud": "cloud",
    "cb": "cloud",
    "temperature": "temperature and dew point",
    "pressure": "pressure (QNH)",
    "wind_shear": "wind shear",
    "trend": "trend",
    "change_group": "change group",
    "valid": "validity period",
    "validity": "validity period",
    "remarks": "remarks",
    "remark": "remarks",
    "terminator": "end of report",
    "phenomenon": "phenomenon",
    "geometry": "area",
}

# Where a missing group belongs when the finding spans the whole report.
_DEFAULT_INDEX: dict[str, int] = {
    "report type": 1,
    "station identifier": 2,
    "observation time": 3,
    "issue time": 3,
    "surface wind": 4,
}

_FIX_HINTS: dict[str, str] = {
    "report type": "start the report with its type, for example METAR, SPECI or TAF.",
    "station identifier": "check the four-letter ICAO location indicator.",
    "observation time": "write the day and time as six digits and Z, for example 111800Z.",
    "issue time": "write the issue day and time as six digits and Z, for example 111700Z.",
    "surface wind": "write the wind as direction, speed and unit, for example 09012KT.",
    "visibility": "write the visibility in metres as four digits, for example 9999.",
    "present weather": "use a weather code from Annex 3, for example SHRA or TSRA.",
    "cloud": "write the cloud as amount and height, for example FEW022 or BKN015CB.",
    "temperature and dew point": "write temperature and dew point as 31/24, with M for minus.",
    "pressure (QNH)": "write the QNH as Q and four digits, for example Q1013.",
    "validity period": "write the validity as DDHH/DDHH, for example 1118/1218.",
    "end of report": "end the report with =.",
}

# Rules whose group role is "report type" but whose fix is not about the type.
_CODE_HINTS: dict[str, str] = {
    "AUTO_MISPLACED": "put AUTO straight after the day and time, for example METAR TTPP 111800Z AUTO.",
    "COR_MISPLACED": "put COR straight after the report type or after the day and time.",
    "NIL_MISPLACED": "put NIL straight after the day and time, with no other groups after it.",
    "NIL_AUTO_CONFLICT": "use AUTO or NIL, not both.",
}


class IssueLike(Protocol):
    """Read-only view of a lint or convert finding."""

    @property
    def severity(self) -> object:
        """Severity value or enum."""
        ...  # pragma: no cover - protocol

    @property
    def code(self) -> str | None:
        """Rule code."""
        ...  # pragma: no cover - protocol

    @property
    def message(self) -> str | None:
        """Plain message."""
        ...  # pragma: no cover - protocol


@dataclass(frozen=True)
class _Group:
    """One space-separated TAC group."""

    start: int
    end: int
    token: str


def tac_groups(tac: str) -> list[_Group]:
    """
    Split a report into its space-separated groups.

    Parameters
    ----------
    tac : str
        Report text.

    Returns
    -------
    list[_Group]
        Groups in order, with their character offsets.

    Examples
    --------
    >>> [g.token for g in tac_groups("METAR ZZZZ 021200Z=")]
    ['METAR', 'ZZZZ', '021200Z=']
    """
    return [_Group(m.start(), m.end(), m.group(0)) for m in _GROUP_RE.finditer(tac)]


def _severity(issue: IssueLike) -> str:
    """
    Lower-case severity name of a finding.

    Parameters
    ----------
    issue : IssueLike
        Finding from lint or validation.

    Returns
    -------
    str
        Severity, or an empty string.
    """
    raw = issue.severity
    value = getattr(raw, "value", raw)
    return str(value or "").strip().lower()


def first_blocking(issues: Iterable[IssueLike]) -> IssueLike | None:
    """
    Return the first critical or error finding.

    Parameters
    ----------
    issues : Iterable[IssueLike]
        Findings in report order.

    Returns
    -------
    IssueLike | None
        First blocking finding, or None when every finding is a warning or note.
    """
    for issue in issues:
        if _severity(issue) in _BLOCKING:
            return issue
    return None


def group_role(issue: IssueLike) -> str:
    """
    Plain name of the group a finding is about.

    Parameters
    ----------
    issue : IssueLike
        Lint or convert finding (``location`` or ``layer`` is read when present).

    Returns
    -------
    str
        Role name, or ``report`` when the finding names no group.
    """
    for key in (getattr(issue, "location", None), getattr(issue, "layer", None)):
        if key and str(key) in _ROLES:
            return _ROLES[str(key)]
    return "report"


def _span(issue: IssueLike) -> tuple[int, int] | None:
    """
    Character span of a finding, when it has one.

    Parameters
    ----------
    issue : IssueLike
        Finding from lint or validation.

    Returns
    -------
    tuple[int, int] | None
        Start and end offsets, or ``None``.
    """
    start = getattr(issue, "start", None)
    end = getattr(issue, "end", None)
    if isinstance(start, int) and isinstance(end, int) and end > start:
        return start, end
    return None


# Loose shape of each role's group, to find a malformed group when the finding
# covers the whole report (for example ``15/X8`` for temperature and dew point).
_ROLE_SHAPES: dict[str, re.Pattern[str]] = {
    "observation time": re.compile(r"^\d{3,6}Z$"),
    "issue time": re.compile(r"^\d{3,6}Z$"),
    "surface wind": re.compile(r"(KT|MPS|KMH)$"),
    "visibility": re.compile(r"^(\d{3,4}|CAVOK|.*SM)$"),
    "temperature and dew point": re.compile(r"^M?\d{1,2}/"),
    "pressure (QNH)": re.compile(r"^[QA]\d"),
    "validity period": re.compile(r"^\d{2,4}/\d{2,4}$"),
}


def _role_index(groups: Sequence[_Group], role: str) -> int | None:
    """
    Index of the first group shaped like the role, skipping the report type and station.

    Parameters
    ----------
    groups : Sequence[_Group]
        Groups of the report, in order.
    role : str
        Plain name of the group, such as ``surface wind``.

    Returns
    -------
    int | None
        Zero-based index, or ``None`` when no group fits.
    """
    shape = _ROLE_SHAPES.get(role)
    if shape is None:
        return None
    for index, group in enumerate(groups):
        if index >= 2 and shape.search(group.token.rstrip("=")):
            return index
    return None


def _token_index(issue: IssueLike, groups: Sequence[_Group], role: str, tac: str) -> int:
    """
    Zero-based index of the group the finding points at.

    Parameters
    ----------
    issue : IssueLike
        Finding from lint or validation.
    groups : Sequence[_Group]
        Groups of the report, in order.
    role : str
        Plain name of the group.
    tac : str
        Report text the span refers to.

    Returns
    -------
    int
        Index into ``groups``.
    """
    span = _span(issue)
    whole = span is None or (span[0] <= groups[0].start and span[1] >= len(tac.rstrip()))
    if span is not None and not whole:
        for index, group in enumerate(groups):
            if group.end > span[0]:
                return index
    found = _role_index(groups, role)
    if found is not None:
        return found
    if role in _DEFAULT_INDEX:
        return min(_DEFAULT_INDEX[role], len(groups)) - 1
    # A group the report lacks: the report stopped at its last group.
    return len(groups) - 1 if role != "report" else 0


def fix_hint(role: str, group: str, hint: str | None, code: str | None = None) -> str:
    """
    One sentence that says how to fix the failing group.

    Parameters
    ----------
    role : str
        Plain group role.
    group : str
        TAC text of the failing group.
    hint : str | None
        Hint text from the finding, used when the role has no fixed advice.
    code : str | None
        Rule code; a few codes have their own advice ahead of the role's.

    Returns
    -------
    str
        Fix sentence.

    Examples
    --------
    >>> fix_hint("end of report", "Q1013", None)
    'End the report with =.'
    """
    advice = _CODE_HINTS.get(code or "") or _FIX_HINTS.get(role)
    if advice:
        return advice[0].upper() + advice[1:]
    if hint and hint.strip():
        return hint.strip()
    return f"Check the group {group} against the {role} format, then convert again."


def build_stop_point(tac: str, issues: Iterable[IssueLike]) -> ConvertStopPoint | None:
    """
    Describe where a convert stopped, from its first blocking finding.

    Parameters
    ----------
    tac : str
        Report text that was converted.
    issues : Iterable[IssueLike]
        Lint findings (with spans) first, then convert findings.

    Returns
    -------
    ConvertStopPoint | None
        Stop point, or None when nothing blocks or the report is empty.
    """
    groups = tac_groups(tac)
    blocking = first_blocking(issues)
    if blocking is None or not groups:
        return None
    role = group_role(blocking)
    index = _token_index(blocking, groups, role, tac)
    group = groups[index]
    return ConvertStopPoint(
        code=blocking.code,
        message=str(blocking.message or blocking.code or "Report has an error"),
        group_index=index + 1,
        group_count=len(groups),
        group_role=role,
        token=group.token,
        start=group.start,
        end=group.end,
        fix_hint=fix_hint(role, group.token, getattr(blocking, "hint", None), blocking.code),
        unchecked_groups=len(groups) - index - 1,
    )


def stop_point_for_convert(
    manual_text: str | None,
    files: Sequence[object] | None,
    lint_report: object | None,
    issues: Iterable[IssueLike],
) -> ConvertStopPoint | None:
    """
    Stop point for a pasted-text convert; None for uploads or empty text.

    Parameters
    ----------
    manual_text : str | None
        Pasted report text.
    files : Sequence[object] | None
        Uploaded files; a stop point is only built for pasted text.
    lint_report : object | None
        Pre-convert lint report whose ``issues`` carry character spans.
    issues : Iterable[IssueLike]
        Convert findings, used when lint found nothing blocking.

    Returns
    -------
    ConvertStopPoint | None
        Stop point, or None.
    """
    if files or not (manual_text or "").strip():
        return None
    lint_issues: list[IssueLike] = list(getattr(lint_report, "issues", None) or [])
    return build_stop_point(str(manual_text), [*lint_issues, *issues])
