"""Render the Station health audit report as CSV or PDF (FR-097).

CSV cells lose line breaks and text direction override characters. A cell
whose first non-space character is ``=``, ``+``, ``-`` or ``@``, or that
starts with a tab, carriage return or line feed, gets a leading ``'`` so
spreadsheets do not run it as a formula.
[Corpus: fr FR-090..FR-097] [Corpus: api]
"""

from __future__ import annotations

import csv
import io
import re
from typing import Final

from src.services.simple_pdf import build_pdf
from src.services.station_health_audit import AuditReport

_FORMULA_START: Final[tuple[str, ...]] = ("=", "+", "-", "@")
_RAW_START: Final[tuple[str, ...]] = ("\t", "\r", "\n")
_LINE_BREAKS: Final[re.Pattern[str]] = re.compile("[\r\n]+")
_BIDI: Final[re.Pattern[str]] = re.compile("[\u202a-\u202e\u2066-\u2069]")


def csv_cell(value: str) -> str:
    """
    Neutralise a CSV cell that a spreadsheet could read as a formula.

    Parameters
    ----------
    value : str
        Cell text.

    Returns
    -------
    str
        Safe cell text.

    Examples
    --------
    >>> csv_cell("=1+1")
    "'=1+1"
    """
    clean = _BIDI.sub("", _LINE_BREAKS.sub(" ", value))
    risky = value.startswith(_RAW_START) or clean.lstrip().startswith(_FORMULA_START)
    return "'" + clean if risky else clean


def render_csv(report: AuditReport) -> str:
    """
    Render the report as CSV: header block, then one block per section.

    Parameters
    ----------
    report : AuditReport
        Report content.

    Returns
    -------
    str
        CSV text.
    """
    buffer = io.StringIO()
    writer = csv.writer(buffer, lineterminator="\r\n")
    for key, value in report.header:
        writer.writerow([csv_cell(key), csv_cell(value)])
    for section in report.sections:
        writer.writerow([])
        writer.writerow([csv_cell(section.title)])
        writer.writerow([csv_cell(col) for col in section.columns])
        writer.writerows([csv_cell(cell) for cell in row] for row in section.rows)
    return buffer.getvalue()


def render_pdf(report: AuditReport) -> bytes:
    """
    Render the report as a text PDF.

    Station rows print as ``Column: value`` lines so wide tables stay readable.

    Parameters
    ----------
    report : AuditReport
        Report content.

    Returns
    -------
    bytes
        PDF bytes.
    """
    lines = [f"{key}: {value}" for key, value in report.header]
    for section in report.sections:
        lines += ["", section.title.upper(), ""]
        if not section.rows:
            lines.append("None.")
        for row in section.rows:
            pairs = [f"{col}: {cell}" for col, cell in zip(section.columns, row, strict=True) if cell]
            lines += [" | ".join(pairs), ""]
    return build_pdf(lines, title="Station health audit report")


__all__ = ["csv_cell", "render_csv", "render_pdf"]
