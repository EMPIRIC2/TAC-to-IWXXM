"""Remove personal data and report text from error reports (TR-17).

Order: URL query strings first (they can hold emails), then email
addresses, then runs of TAC-like tokens.
"""

from __future__ import annotations

import re

EMAIL_MARK = "[email]"
TAC_MARK = "[report text removed]"

_QUERY_RE = re.compile(r"(?P<base>(?:[a-z][a-z0-9+.\-]*://|/)[^\s?#]*)\?[^\s#]*", re.IGNORECASE)
_EMAIL_RE = re.compile(r"[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+(?:\.[A-Za-z0-9\-]+)+")
# TAC token: uppercase letters, digits, slashes; optional sign prefix and "=" end.
_TAC_TOKEN = r"[+\-]?[A-Z0-9/]+=?"
_TAC_RUN_RE = re.compile(rf"(?<!\S){_TAC_TOKEN}(?:\s+{_TAC_TOKEN}){{2,}}(?!\S)")


def scrub_text(text: str) -> str:
    """
    Scrub query strings, email addresses, and TAC report text.

    A run of three or more consecutive TAC-like tokens (for example
    ``METAR TTPP 021200Z 09010KT``) becomes ``[report text removed]``.

    Parameters
    ----------
    text : str
        Raw message or stack.

    Returns
    -------
    str
        Scrubbed text.
    """
    out = _QUERY_RE.sub(r"\g<base>", text)
    out = _EMAIL_RE.sub(EMAIL_MARK, out)
    return _TAC_RUN_RE.sub(TAC_MARK, out)


def scrub_optional(text: str | None) -> str | None:
    """
    Scrub text when present.

    Parameters
    ----------
    text : str or None
        Raw text.

    Returns
    -------
    str or None
        Scrubbed text, or None.
    """
    if text is None:
        return None
    return scrub_text(text)
