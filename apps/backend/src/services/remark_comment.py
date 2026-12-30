"""Keep the remarks of a report as a comment in its IWXXM.

The international report has no element for remarks. [Corpus: api §convert]
"""

from __future__ import annotations

import re

from src.services.tac_findings import Finding

_REMARKS = re.compile(r"\bRMKS?\b\s*([^=]*)", re.IGNORECASE)
_NOT_XML = re.compile(r"[^\t\n\r\x20-\ud7ff\ue000-\ufffd\U00010000-\U0010ffff]")


def keep_remarks(xml: str, tac: str, findings: list[Finding]) -> tuple[str, list[Finding]]:
    """
    Write the remarks before the last closing tag, and say so in the findings.

    Parameters
    ----------
    xml : str
        IWXXM document.
    tac : str
        Report text.
    findings : list[Finding]
        Findings of the converter. ``REMARKS_EXCLUDED`` tells that there are remarks.

    Returns
    -------
    tuple[str, list[Finding]]
        Document and findings; both unchanged for a report without remarks.

    Examples
    --------
    >>> note = Finding("REMARKS_EXCLUDED", "info", "", "convert")
    >>> keep_remarks("<a>1</a>", "METAR TTPP RMK A--B=", [note])[0].splitlines()
    ['<a>1<!-- RMK A- -B -->', '</a>']
    """
    remarks = _REMARKS.search(tac)
    if remarks is None or all(item.code != "REMARKS_EXCLUDED" for item in findings):
        return xml, findings
    # XML does not allow two hyphens in a row in a comment.
    text = re.sub("-(?=-)", "- ", " ".join(_NOT_XML.sub(" ", remarks[1]).split()))
    end = xml.rindex("</")
    kept = Finding(
        code="REMARKS_RETAINED",
        severity="info",
        message="The remarks are kept as a comment at the end of the IWXXM.",
        step="convert",
        location="remarks",
        start=remarks.start(),
        end=remarks.end(),
    )
    return (
        f"{xml[:end]}<!-- RMK {text} -->\n{xml[end:]}",
        [kept if item.code == "REMARKS_EXCLUDED" else item for item in findings],
    )


__all__ = ["keep_remarks"]
