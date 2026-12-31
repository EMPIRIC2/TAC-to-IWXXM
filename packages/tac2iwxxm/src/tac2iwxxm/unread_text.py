"""Keep track of which words of a report were read, so the rest can be named in a warning.

[Corpus: product §F6] [Corpus: domain]
"""

from __future__ import annotations

import re
from typing import Any

# Stands in for text that was read. It is not a space, so no pattern can match across it.
READ = "\x00"

# Punctuation round a run. The sign of a weather code such as ``-BR`` is not punctuation.
_EDGES = re.compile(r"^(?:[ .,;=]|-(?!\w))+|[ .,;=-]+$")


class TacReader:
    """
    Report text that remembers which parts were read.

    Parameters
    ----------
    text : str
        Report text.

    Examples
    --------
    >>> reader = TacReader("SEV TURB MOV E 10-15KT")
    >>> reader.take(re.compile("SEV TURB")).group()
    'SEV TURB'
    >>> reader.take(re.compile("MOV [NESW]")).group()
    'MOV E'
    >>> reader.unread()
    ['10-15KT']
    """

    def __init__(self, text: str) -> None:
        """
        Store ``text`` with nothing read yet.

        Parameters
        ----------
        text : str
            Report text.
        """
        self.text = text

    def take(self, pattern: re.Pattern[str]) -> re.Match[str] | None:
        """
        Return the first match in the unread text and mark it as read.

        Parameters
        ----------
        pattern : re.Pattern[str]
            Pattern of one group of the report.

        Returns
        -------
        re.Match[str] | None
            The match, or ``None``.
        """
        match = pattern.search(self.text)
        if match is not None:
            self.mark(*match.span())
        return match

    def take_all(self, pattern: re.Pattern[str]) -> list[re.Match[str]]:
        """
        Return every match in the unread text and mark them as read.

        Parameters
        ----------
        pattern : re.Pattern[str]
            Pattern of one group of the report.

        Returns
        -------
        list[re.Match[str]]
            The matches in text order.
        """
        matches = list(pattern.finditer(self.text))
        for match in matches:
            self.mark(*match.span())
        return matches

    def mark(self, start: int, end: int) -> None:
        """
        Mark a part of the text as read.

        Parameters
        ----------
        start : int
            Index of the first character.
        end : int
            Index after the last character.
        """
        self.text = self.text[:start] + READ * (end - start) + self.text[end:]

    def unread(self, joining: re.Pattern[str] | None = None) -> list[str]:
        """
        Return each run of text that was not read.

        Parameters
        ----------
        joining : re.Pattern[str] | None, optional
            Words with no value of their own, such as ``AND``. A run of only these is skipped.

        Returns
        -------
        list[str]
            Runs of words in text order, with single spaces.

        Examples
        --------
        >>> TacReader("AND WI - ").unread(re.compile("AND|WI"))
        []
        """
        runs: list[str] = []
        for run in self.text.split(READ):
            words = [word.strip(".,;:=-") for word in run.split() if re.search(r"\w", word)]
            if not all(joining and joining.fullmatch(word) for word in words):
                runs.append(_EDGES.sub("", " ".join(run.split())))
        return runs


def note_unread(ir: dict[str, Any], text: str | TacReader) -> None:
    """
    Keep text that is not in the IWXXM, for the warning that quotes it.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed report that receives ``unread_lines``.
    text : str | TacReader
        Text of which nothing was read, or a reader that knows what was read.
    """
    reader = TacReader(text) if isinstance(text, str) else text
    lines = [{"label": "", "text": run} for run in reader.unread() if run]
    if lines:
        ir.setdefault("unread_lines", []).extend(lines)


__all__ = ["TacReader", "note_unread"]
