"""Split an advisory into its labelled fields."""

from __future__ import annotations

import re

_FIELD_LINE = re.compile(r"^(?P<key>[A-Z0-9 /+]+?):\s*(?P<val>.*)$")


# Forecast labels vary: "+6 HR", "+6HR", a line break inside the label, no colon.
_FCST_LABEL = re.compile(
    r"^[ \t]*FCST\s+(?P<what>VA\s+CLD|PSN|MAX\s+WIND)\b(?:\s*\+\s*(?P<hours>\d{1,2})\s*(?:H(?:(?:OU)?RS?)?\b|(?=\s*:)))?"
    r"(?P<colon>\s*:)?",
    re.MULTILINE | re.IGNORECASE,
)


# A forecast line whose label is not in the template, such as "FCST VA CLD (+6 HR): ...".
_FCST_LINE = re.compile(r"FCST\b(?P<val>.*)$", re.IGNORECASE)


_PSN_WITHOUT_COLON = re.compile(r"^[ \t]*PSN[ \t]+(?=[NS]\d)", re.MULTILINE)
_RMK_LABEL = re.compile(r"^[ \t]*RMK\s*:", re.MULTILINE)


_NIL_REASON = {
    "UNKNOWN": "unknown",
    "NIL": "missing",
    "NOT AVBL": "missing",
    "NOT AVAILABLE": "missing",
    "NOT PROVIDED": "missing",
}


def clean_text(value: str) -> str:
    """
    Return a field value on one line, without the report end mark.

    Parameters
    ----------
    value : str
        Raw field value.

    Returns
    -------
    str
        Value with single spaces and no trailing ``=`` or ``$$``.
    """
    return " ".join(value.split()).rstrip("=$ ")


def _normalise_labels(text: str) -> str:
    """
    Write forecast and position labels in the template form.

    ``FCST PSN +6HR:``, a label split over two lines and a label without its
    colon all name the same template line. Text after ``RMK:`` needs the colon,
    because remarks are free text.

    Parameters
    ----------
    text : str
        Advisory TAC.

    Returns
    -------
    str
        The TAC with ``FCST VA CLD +6 HR:`` style labels.
    """
    remarks = _RMK_LABEL.search(text)
    limit = remarks.start() if remarks else len(text)

    def _label(match: re.Match[str]) -> str:
        """
        Rewrite one forecast label.

        Parameters
        ----------
        match : re.Match[str]
            ``_FCST_LABEL`` match.

        Returns
        -------
        str
            Template label, or the text unchanged when it is not a label.
        """
        hours = match.group("hours")
        if not match.group("colon") and (hours is None or match.start() > limit):
            return match.group(0)
        what = " ".join(match.group("what").upper().split())
        return f"FCST {what}: " if hours is None else f"FCST {what} +{int(hours)} HR: "

    head = _PSN_WITHOUT_COLON.sub("PSN: ", text[:limit])
    limit = len(head)
    return _FCST_LABEL.sub(_label, head + text[remarks.start() :] if remarks else head)


def split_fields(
    text: str,
    *,
    known: frozenset[str] | None = None,
    unread: list[dict[str, str]] | None = None,
) -> dict[str, str]:
    """
    Split an advisory into its labelled lines.

    Parameters
    ----------
    text : str
        Advisory TAC.

    known : frozenset[str] | None, optional
        Template labels. A line with any other label, or a repeated label,
        goes to ``unread``. ``None`` accepts every label.

    unread : list[dict[str, str]] | None, optional
        Collects lines that no element is built from.

    Returns
    -------
    dict[str, str]
        Value for each label, in TAC order.
    """
    lines: list[list[str]] = []
    seen: set[str] = set()
    for raw in _normalise_labels(text).splitlines():
        line = raw.strip()
        if not line:
            continue
        in_remarks = bool(lines) and lines[-1][0] == "RMK"
        match = _FIELD_LINE.match(line)
        if match is None and not in_remarks and (forecast := _FCST_LINE.match(line)):
            # Never read it as part of the line above.
            lines.append(["FCST", forecast.group("val").strip()])
            continue
        if match:
            key = re.sub(r"\s+", " ", match.group("key").strip().upper())
            template = known is None or key in known or key.startswith("FCST ")
            # Remarks are free text: only a template label not used yet ends them.
            if not (in_remarks and (not template or key in seen)):
                lines.append([key, match.group("val").strip()])
                seen.add(key)
                continue
        if lines:
            lines[-1][1] = f"{lines[-1][1]} {line}".strip()
    out: dict[str, str] = {}
    for key, value in lines:
        if known is not None and unread is not None and (key in out or not (key in known or key.startswith("FCST "))):
            unread.append({"label": key, "text": clean_text(value)})
        else:
            out[key] = value
    return out


def left_over(value: str, *read: re.Pattern[str]) -> str:
    """
    Return the text of a value that the given patterns do not cover.

    Parameters
    ----------
    value : str
        Field value.

    *read : re.Pattern[str]
        Patterns for the parts that were read, each used once.

    Returns
    -------
    str
        Text left out, empty when all was read.
    """
    text = clean_text(value)
    for pattern in read:
        text = pattern.sub(" ", text, count=1)
    return " ".join(text.split())


def nil_reason(value: str) -> str | None:
    """
    Return the WMO nil reason for a value the TAC says it does not have.

    Parameters
    ----------
    value : str
        Field value.

    Returns
    -------
    str | None
        ``unknown`` or ``missing``, or ``None`` when the value is not such a phrase.
    """
    return _NIL_REASON.get(clean_text(value).upper())


def check_status(fields: dict[str, str], unread: list[dict[str, str]]) -> None:
    """
    Report a ``STATUS`` line that is neither a test nor an exercise.

    ``convert`` sets ``permissibleUsage`` from ``TEST`` and ``EXER``.

    Parameters
    ----------
    fields : dict[str, str]
        Labelled lines.

    unread : list[dict[str, str]]
        Collects text that was left out.
    """
    status = clean_text(fields.get("STATUS", "TEST")).upper()
    if status not in {"TEST", "EXER", "EXERCISE"}:
        unread.append({"label": "STATUS", "text": status})


__all__ = ["check_status", "clean_text", "left_over", "nil_reason", "split_fields"]
