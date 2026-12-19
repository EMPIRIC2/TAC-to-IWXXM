r"""Tiny dependency-free PDF writer: Helvetica text lines with page breaks.

Used by the Station health audit report (FR-097). Text is made ASCII-safe and
``(``, ``)`` and ``\\`` are escaped. Long lines wrap at word boundaries.
[Corpus: fr FR-090..FR-097] [Corpus: deps]
"""

from __future__ import annotations

import textwrap
import unicodedata
from typing import Final

PAGE_WIDTH: Final[int] = 595
PAGE_HEIGHT: Final[int] = 842
MARGIN: Final[int] = 40
FONT_SIZE: Final[int] = 9
LEADING: Final[int] = 12
WRAP_CHARS: Final[int] = 105
LINES_PER_PAGE: Final[int] = (PAGE_HEIGHT - 2 * MARGIN) // LEADING

_REPLACE: Final[dict[str, str]] = {
    "\u2265": ">=",
    "\u2264": "<=",
    "\u00f7": "/",
    "\u2013": "-",
    "\u2014": "-",
    "\u00b7": "-",
    "\u2018": "'",
    "\u2019": "'",
    "\u201c": '"',
    "\u201d": '"',
    "\u2026": "...",
    "\u2713": "yes",
    "\u2715": "no",
    "\u25bc": "v",
    "\u25b2": "^",
}


def ascii_safe(text: str) -> str:
    """
    Map text to printable ASCII (known symbols spelled out, accents dropped).

    Parameters
    ----------
    text : str
        Any text.

    Returns
    -------
    str
        Printable ASCII text; other characters become ``?``.

    Examples
    --------
    >>> ascii_safe("Curaçao ≥ 95%")
    'Curacao >= 95%'
    """
    for key, value in _REPLACE.items():
        text = text.replace(key, value)
    decomposed = unicodedata.normalize("NFKD", text)
    out: list[str] = []
    for char in decomposed:
        if unicodedata.combining(char):
            continue
        out.append(char if " " <= char <= "~" else "?")
    return "".join(out)


def escape_pdf_text(text: str) -> str:
    r"""
    Escape a string for a PDF literal string.

    Parameters
    ----------
    text : str
        ASCII text.

    Returns
    -------
    str
        Text with ``\\``, ``(`` and ``)`` escaped.
    """
    return text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def wrap_lines(lines: list[str]) -> list[str]:
    """
    Make lines ASCII-safe and wrap long ones.

    Parameters
    ----------
    lines : list[str]
        Input lines (empty strings keep blank lines).

    Returns
    -------
    list[str]
        Wrapped ASCII lines.
    """
    out: list[str] = []
    for line in lines:
        safe = ascii_safe(line)
        out.extend(textwrap.wrap(safe, WRAP_CHARS, break_long_words=True) or [""])
    return out


def _page_stream(lines: list[str]) -> bytes:
    """
    Build the content stream for one page.

    Parameters
    ----------
    lines : list[str]
        Wrapped ASCII lines for the page.

    Returns
    -------
    bytes
        Content stream bytes.
    """
    top = PAGE_HEIGHT - MARGIN - FONT_SIZE
    parts = [f"BT /F1 {FONT_SIZE} Tf {LEADING} TL {MARGIN} {top} Td"]
    parts.extend(f"({escape_pdf_text(line)}) Tj T*" for line in lines)
    parts.append("ET")
    return "\n".join(parts).encode("ascii")


def build_pdf(lines: list[str], *, title: str = "Report") -> bytes:
    """
    Build a PDF document with one text line per entry.

    Parameters
    ----------
    lines : list[str]
        Text lines; long lines wrap and pages break every ``LINES_PER_PAGE``.
    title : str
        Document title for the PDF info dictionary.

    Returns
    -------
    bytes
        PDF file bytes.
    """
    wrapped = wrap_lines(lines) or [""]
    pages = [wrapped[i : i + LINES_PER_PAGE] for i in range(0, len(wrapped), LINES_PER_PAGE)]
    page_ids = [5 + 2 * index for index in range(len(pages))]
    kids = " ".join(f"{pid} 0 R" for pid in page_ids)
    objects: list[bytes] = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        f"<< /Type /Pages /Kids [{kids}] /Count {len(pages)} >>".encode("ascii"),
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
        f"<< /Title ({escape_pdf_text(ascii_safe(title))}) /Producer (TAC to IWXXM) >>".encode("ascii"),
    ]
    for pid, page_lines in zip(page_ids, pages, strict=True):
        stream = _page_stream(page_lines)
        objects.append(
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {PAGE_WIDTH} {PAGE_HEIGHT}] "
            f"/Resources << /Font << /F1 3 0 R >> >> /Contents {pid + 1} 0 R >>".encode("ascii")
        )
        objects.append(f"<< /Length {len(stream)} >>\nstream\n".encode("ascii") + stream + b"\nendstream")
    out = bytearray(b"%PDF-1.4\n")
    offsets: list[int] = []
    for number, body in enumerate(objects, start=1):
        offsets.append(len(out))
        out += f"{number} 0 obj\n".encode("ascii") + body + b"\nendobj\n"
    xref_at = len(out)
    out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode("ascii")
    for offset in offsets:
        out += f"{offset:010d} 00000 n \n".encode("ascii")
    out += f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R /Info 4 0 R >>\nstartxref\n{xref_at}\n%%EOF\n".encode(
        "ascii"
    )
    return bytes(out)


__all__ = ["LINES_PER_PAGE", "ascii_safe", "build_pdf", "escape_pdf_text", "wrap_lines"]
