"""Report texts with their place, and findings on one value."""

from __future__ import annotations

import re
from dataclasses import dataclass

from tac_validate.issue_registry import issue_from
from tac_validate.models import Issue

# Free text: a remark may quote any number.
_REMARK = {
    True: re.compile(r"\bRMK\b.*", re.DOTALL),
    False: re.compile(r"\bRMK:.*?(?=\n[ \t]*NXT\b|\Z)", re.DOTALL),
}
_REPORT = re.compile(r"[^=]+?(?==|\n[ \t]*(?:METAR|SPECI|TAF)\b|\Z)")
_REMARK_TOKEN = frozenset({"METAR", "SPECI", "TAF"})


@dataclass(frozen=True)
class Part:
    """
    One report of a text.

    Attributes
    ----------
    text : str
        Report in upper case, with its remarks as spaces.
    offset : int
        Place of its first character in the full text.
    """

    text: str
    offset: int

    def issue(self, code: str, match: re.Match[str], group: int | str = 0) -> Issue:
        """
        Build a finding on a matched value.

        Parameters
        ----------
        code : str
            Registered rule code.
        match : re.Match[str]
            Match in the text of the part.
        group : int | str, optional
            Group that holds the value. By default the full match.

        Returns
        -------
        Issue
            Finding with the place of the value.
        """
        return self.mark(code, *match.span(group))

    def mark(self, code: str, start: int, end: int) -> Issue:
        """
        Build a finding on a place in the text.

        Parameters
        ----------
        code : str
            Registered rule code.
        start : int
            First character in the text of the part.
        end : int
            Character after the last one.

        Returns
        -------
        Issue
            Finding with the place in the full text.
        """
        token = self.text[start:end]
        return issue_from(code, token=token, location="value", start=self.offset + start, end=self.offset + end)


def report_parts(tac_text: str, product: str) -> list[Part]:
    """
    Split a text at its report terminators, and at the next report when one is missing.

    Parameters
    ----------
    tac_text : str
        TAC text.
    product : str
        TAC product in upper case.

    Returns
    -------
    list[Part]
        Reports in order, without empty ones.
    """
    remark = _REMARK[product in _REMARK_TOKEN]
    return [
        Part(remark.sub(lambda match: " " * len(match[0]), piece[0].upper()), piece.start())
        for piece in _REPORT.finditer(tac_text)
        if piece[0].strip()
    ]


__all__ = ["Part", "report_parts"]
