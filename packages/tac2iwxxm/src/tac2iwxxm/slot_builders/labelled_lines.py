"""Read the labelled lines of a space weather advisory or a VONA, and keep what was not read.

[Corpus: product §F28] [Corpus: product §F32] [Corpus: domain]
"""

from __future__ import annotations

import re
from datetime import UTC, datetime, timedelta

import metar_shared.tac_patterns as _tac_patterns
from tac2iwxxm.time_anchor import short_dtg_to_iso
from tac2iwxxm.unread_text import TacReader

_LABEL = re.compile(r"(?P<key>[A-Z0-9 /+]+?)\s*:\s*(?P<val>.*)")
_DTG = re.compile(r"(?<!\w)(?:\d{8}|\d{2})\s*/\s*\d{4}\s*Z\b")
_STATUS = frozenset({"TEST", "EXERCISE"})


class LabelledLines:
    r"""
    Lines of a report by label, with the text that has no place in the IWXXM.

    Parameters
    ----------
    tac : str
        Report text.
    title : str
        First words of the report, such as ``SWX ADVISORY``.
    labels : frozenset[str]
        Labels of the template.
    free_text : frozenset[str]
        Labels whose value is free text. Only a template label that was not used yet ends it.

    Examples
    --------
    >>> report = LabelledLines("VONA\nSVO: KVERT\nWIND: N", "VONA", frozenset({"SVO"}), frozenset())
    >>> report.value("SVO"), report.unread
    ('KVERT', [{'label': '', 'text': 'WIND: N'}])
    """

    def __init__(self, tac: str, title: str, labels: frozenset[str], free_text: frozenset[str]) -> None:
        """
        Split ``tac`` into its lines.

        Parameters
        ----------
        tac : str
            Report text.
        title : str
            First words of the report.
        labels : frozenset[str]
            Labels of the template.
        free_text : frozenset[str]
            Labels whose value is free text.
        """
        self.unread: list[dict[str, str]] = []
        self._values: dict[str, str] = {}
        lines: list[tuple[str, list[str]]] = [("", [])]
        for raw in tac.splitlines():
            line = " ".join(raw.split())
            match = _LABEL.fullmatch(line)
            key = " ".join(match["key"].split()) if match else ""
            is_new = key in labels and all(key != used for used, _ in lines)
            if match and (is_new or lines[-1][0] not in free_text):
                # The whole line is kept for a label that is not in the template.
                lines.append((key, [match["val"]]) if key in labels else ("", [line]))
            elif line:
                lines[-1][1].append(line)
        heading, *rest = lines
        # A WMO heading and the title are not part of the values.
        for text in heading[1]:
            if not _tac_patterns.AHL_HEADING_LINE.match(text):
                self.leave_out("", re.sub(rf"^{title}\b", "", text, flags=re.IGNORECASE))
        for key, parts in rest:
            value = " ".join(" ".join(parts).split()).rstrip("=$ ")
            if key and key not in self._values:
                self._values[key] = value
            else:
                self.leave_out(key, value)
        if self.value("STATUS").upper() not in _STATUS:
            self.leave_out("STATUS", self.value("STATUS"))

    def value(self, label: str) -> str:
        """
        Return the value of a line.

        Parameters
        ----------
        label : str
            Label of the template.

        Returns
        -------
        str
            Value on one line, empty when the line is absent.
        """
        return self._values.get(label, "")

    def leave_out(self, label: str, text: str) -> None:
        """
        Record text that is not in the IWXXM.

        Parameters
        ----------
        label : str
            Label of the line, empty for text with no template label.
        text : str
            Text left out. Text with no word is ignored.
        """
        if re.search(r"\w", text):
            self.unread.append({"label": label, "text": text.strip(" .,;=")})

    def time(self, label: str) -> str | None:
        """
        Read a line that is one date and time, such as ``20240216/0130Z``.

        Parameters
        ----------
        label : str
            Label of the template.

        Returns
        -------
        str | None
            ISO time, or ``None`` when the line has no time that exists.
        """
        reader = TacReader(self.value(label))
        time = read_time(reader)
        for text in reader.unread():
            self.leave_out(label, text)
        return time


def read_time(reader: TacReader, *, issue_iso: str | None = None) -> str | None:
    """
    Take the first ``YYYYMMDD/HHMMZ`` or ``DD/HHMMZ`` group that is a real time.

    Parameters
    ----------
    reader : TacReader
        Line of the report. A group that is not a real time stays unread.
    issue_iso : str | None, optional
        Issue time, for a line that gives a later time. ``DD/HHMMZ`` is dated from it.

    Returns
    -------
    str | None
        ISO time, or ``None``.

    Examples
    --------
    >>> read_time(TacReader("20240216/0130Z"))
    '2024-02-16T01:30:00Z'
    >>> read_time(TacReader("20241316/0130Z")) is None
    True
    """
    match = _DTG.search(reader.text)
    if match is None:
        return None
    group = "".join(match.group().split())
    if issue_iso is not None and group[2] == "/":
        time = nearest_time(group[:2], group[3:7], issue_iso)
        if time is not None:
            reader.mark(*match.span())
        return time
    # No year and month: bulletin anchor or current UTC date (conversion time).
    time = short_dtg_to_iso(group) or f"{group[:4]}-{group[4:6]}-{group[6:8]}T{group[9:11]}:{group[11:13]}:00Z"
    try:
        datetime.fromisoformat(time)
    except ValueError:
        return None
    reader.mark(*match.span())
    return time


def nearest_time(day: str, clock: str, issue_iso: str) -> str | None:
    """
    Date a ``DD/HHMMZ`` group with the month that puts it nearest to the issue time.

    Parameters
    ----------
    day : str
        Day of the month.
    clock : str
        Hours and minutes.
    issue_iso : str
        Issue time of the report.

    Returns
    -------
    str | None
        ISO time, or ``None`` when no such time exists.

    Examples
    --------
    >>> nearest_time("01", "0100", "2020-11-30T19:00:00Z")
    '2020-12-01T01:00:00Z'
    >>> nearest_time("45", "0100", "2020-11-30T19:00:00Z") is None
    True
    """
    issued = datetime.fromisoformat(issue_iso)
    near: list[datetime] = []
    for month in (issued.replace(day=1) - timedelta(days=1), issued, issued.replace(day=28) + timedelta(days=4)):
        try:
            near.append(datetime.strptime(f"{month:%Y%m}{day}{clock}", "%Y%m%d%H%M").replace(tzinfo=UTC))
        except ValueError:
            continue
    if not near:
        return None
    return f"{min(near, key=lambda when: abs(when - issued)):%Y-%m-%dT%H:%M:%SZ}"


__all__ = ["LabelledLines", "nearest_time", "read_time"]
