"""Shared text rules for the Beta page request schemas [Corpus: api] [Corpus: tests].

- Control characters (C0, DEL, C1) and lone surrogates are refused; line
  breaks and tabs only where a field is multi-line.
- Text direction override characters (U+202A to U+202E, U+2066 to U+2069) are
  refused in names, titles and subjects.
- A name or title that holds only spaces, zero-width or other format
  characters counts as empty.
"""

from __future__ import annotations

import re
import unicodedata
from typing import Final

_CONTROL: Final[re.Pattern[str]] = re.compile("[\x00-\x1f\x7f-\x9f\ud800-\udfff]")
_CONTROL_KEEP_LINES: Final[re.Pattern[str]] = re.compile("[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\ud800-\udfff]")
_BIDI: Final[re.Pattern[str]] = re.compile("[\u202a-\u202e\u2066-\u2069]")


def reject_control(value: str, *, keep_lines: bool = False) -> str:
    """Raise when ``value`` holds control characters or lone surrogates.

    Parameters
    ----------
    value : str
        Text to check.
    keep_lines : bool
        Allow tab, line feed and carriage return. By default ``False``.

    Returns
    -------
    str
        ``value`` unchanged.

    Raises
    ------
    ValueError
        When a control character is present.
    """
    pattern = _CONTROL_KEEP_LINES if keep_lines else _CONTROL
    if pattern.search(value):
        raise ValueError("Remove control characters.")
    return value


def reject_bidi(value: str) -> str:
    """Raise when ``value`` holds text direction override characters.

    Parameters
    ----------
    value : str
        Text to check.

    Returns
    -------
    str
        ``value`` unchanged.

    Raises
    ------
    ValueError
        When an override character is present.
    """
    if _BIDI.search(value):
        raise ValueError("Remove text direction control characters.")
    return value


def has_visible(value: str) -> bool:
    """Return ``True`` when ``value`` holds a character that is not a space or format character.

    Parameters
    ----------
    value : str
        Text to check.

    Returns
    -------
    bool
        Whether a visible character is present.
    """
    return any(unicodedata.category(char)[0] not in ("Z", "C") for char in value)


def line_text(value: str, *, required: bool) -> str:
    """Check a one-line name, title or subject and return it trimmed.

    Parameters
    ----------
    value : str
        Candidate text.
    required : bool
        When ``True`` an empty result is refused.

    Returns
    -------
    str
        Trimmed text (may be empty when not required).

    Raises
    ------
    ValueError
        On control or direction characters, or text that is only invisible.
    """
    trimmed = reject_bidi(reject_control(value)).strip()
    if (required or trimmed) and not has_visible(trimmed):
        raise ValueError("Enter visible text.")
    return trimmed


__all__ = ["has_visible", "line_text", "reject_bidi", "reject_control"]
