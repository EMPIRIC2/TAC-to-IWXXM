"""Remove personal data and report text from error reports (TR-17).

Order: normalize (NFKC, drop zero-width and bidi characters), then URL
userinfo, fragments, and query strings, then bearer tokens, JWTs, and
``key=value`` secrets, then email addresses (with ``(at)`` / ``[dot]`` /
``%40`` forms), then home-directory names, then runs of TAC-like tokens,
then a station id after ``station`` / ``airport`` / ``aerodrome`` / ``icao``.
The rules remove too much rather than too little.
"""

from __future__ import annotations

import re
import unicodedata
from typing import NamedTuple

try:
    from ..schemas.privacy_fields import INVISIBLE_RE
except ImportError:  # pragma: no cover - script load
    from schemas.privacy_fields import INVISIBLE_RE  # type: ignore[no-redef]

EMAIL_MARK = "[email]"
TAC_MARK = "[report text removed]"
TOKEN_MARK = "[token]"
USER_MARK = "[user]"
STATION_MARK = "[station]"

_STOP = "\\s\"'<>`"
_USERINFO_RE = re.compile(r"(?P<scheme>(?:\b[a-z][a-z0-9+.\-]*:)?//)[^\s/?#@]+@", re.IGNORECASE)
# "?" or "#" glued to a word: query string or fragment, with or without a scheme.
# Stops before a stack ":line:col" suffix.
_QUERY_RE = re.compile(rf"(?<=\S)[?#](?=[^{_STOP}])[^{_STOP}]*?(?=(?::\d+){{0,2}}\)?(?:[{_STOP}]|$))")
_BEARER_RE = re.compile(r"\bbearer\s+\S+", re.IGNORECASE)
_JWT_RE = re.compile(r"(?<![\w\-])eyJ[\w\-]{5,}(?:\.[\w\-]*){0,2}")
_SECRET_RE = re.compile(
    r"\b(?P<key>access_token|refresh_token|id_token|token|api[_-]?key|secret|password|passwd|pwd)"
    r"(?P<sep>\s*[=:]\s*)[\"']?[^\s\"',;&]+",
    re.IGNORECASE,
)

_AT = r"(?:\s?@\s?|%40|\s*[(\[{<]\s*at\s*[)\]}>]\s*)"
_DOT = r"(?:\.|\s*[(\[{<]\s*dot\s*[)\]}>]\s*)"
_LOCAL = r"(?:\"[^\"\n]{1,64}\"|[\w.%+\-!#$&'*/=?^{|}~]+)"
_DOMAIN = rf"(?:[\w\-]+(?:{_DOT}[\w\-]+)+|localhost\b|\[[0-9a-f:.]+\])"
_EMAIL_RE = re.compile(rf"{_LOCAL}{_AT}{_DOMAIN}", re.IGNORECASE)
_EMAIL_WORDS_RE = re.compile(r"[\w.+\-]+\s+at\s+[\w\-]+(?:\s+dot\s+[\w\-]+)+", re.IGNORECASE)
_HOME_RE = re.compile(
    r"(?P<root>/Users/|/home/|\b[a-z]:(?:\\{1,2}|/)Users(?:\\{1,2}|/))[^/\\\s\"'<>:]+",
    re.IGNORECASE,
)

_PRODUCTS = r"METAR|SPECI|TAF|SIGMET|AIRMET|VAA|TCA|SWXA|VONA"
_PRODUCT_RE = re.compile(rf"(?:{_PRODUCTS}|COR|AMD)", re.IGNORECASE)
_TIME_RE = re.compile(r"\d{6}Z", re.IGNORECASE)
_STRONG_RE = re.compile(
    rf"(?:{_PRODUCTS}|CAVOK|NOSIG|RMK|NSC|NCD|SKC|BECMG|TEMPO|\d{{6}}Z"
    r"|(?:\d{3}|VRB)\d{2,3}(?:G\d{2,3})?(?:KT|MPS)|\d{3}V\d{3}"
    r"|(?:FEW|SCT|BKN|OVC)\d{3}(?:CB|TCU)?|VV\d{3}|[QA]\d{4}|M?\d{2}/M?\d{2}|\d{4}/\d{4}"
    r"|FM\d{6}|PROB\d{2}|R\d{2}[LCR]?/\S+|\d{1,2}SM|P6SM|SLP\d{3}|AO[12]A?)",
    re.IGNORECASE,
)
_WEAK_RE = re.compile(r"(?=[^\d]*\d)[A-Z0-9/+\-.]{2,12}", re.IGNORECASE)
_UPPER_RE = re.compile(r"[A-Z]{2,8}")
_ICAO_RE = re.compile(r"[A-Z]{4}", re.IGNORECASE)
# Zero-width separators are dropped, which glues tokens: KJFK121151Z...
_GLUED_RE = re.compile(r"[A-Z]{4}\d{6}Z", re.IGNORECASE)
_TOKEN_RE = re.compile(r"[^\s,;:\"'`\[\](){}<>]+")
_ESCAPE_RE = re.compile(r"\\[nrt]")
_STATION_RE = re.compile(
    r"(?P<lead>\b(?i:station|airport|aerodrome|icao|stn)(?:\s+(?i:id|code))?\s*[:=#]?\s*[\"']?)[A-Z]{4}\b"
)


class _Token(NamedTuple):
    """
    One token of the probe text.

    Attributes
    ----------
    start : int
        Start offset.
    end : int
        End offset.
    text : str
        Token text without a leading sign or a trailing ``=``.
    """

    start: int
    end: int
    text: str


def normalize(text: str) -> str:
    r"""
    Apply NFKC and drop zero-width and bidi characters.

    Parameters
    ----------
    text : str
        Raw text.

    Returns
    -------
    str
        Normalized text (the fullwidth at sign U+FF20 becomes ``@``).

    Examples
    --------
    >>> normalize("ops\uff20example.org\u200b")
    'ops@example.org'
    """
    return INVISIBLE_RE.sub("", unicodedata.normalize("NFKC", text))


def _probe(text: str) -> str:
    r"""
    Same-length copy of ``text`` where line breaks, tabs, and ``\n`` escapes are spaces.

    Parameters
    ----------
    text : str
        Text to match on.

    Returns
    -------
    str
        Probe text with the same offsets.
    """
    spaced = re.sub(r"[\r\n\t]", " ", text)
    return _ESCAPE_RE.sub("  ", spaced)


def _tokens(probe: str) -> list[_Token]:
    """
    Split the probe on whitespace, commas, quotes, brackets, and colons.

    Parameters
    ----------
    probe : str
        Probe text.

    Returns
    -------
    list of _Token
        Tokens with offsets.
    """
    return [_Token(m.start(), m.end(), m.group().lstrip("+-").rstrip("=")) for m in _TOKEN_RE.finditer(probe)]


def _is_icao_near_report(tokens: list[_Token], index: int) -> bool:
    """
    True for a 4-letter id after a product keyword or before a ``DDHHMMZ`` group.

    Parameters
    ----------
    tokens : list of _Token
        All tokens.
    index : int
        Token index.

    Returns
    -------
    bool
        Whether the token is a station id inside report text.
    """
    if not _ICAO_RE.fullmatch(tokens[index].text):
        return False
    after_product = index > 0 and bool(_PRODUCT_RE.fullmatch(tokens[index - 1].text))
    before_time = index + 1 < len(tokens) and bool(_TIME_RE.fullmatch(tokens[index + 1].text))
    return after_product or before_time


def _kind(tokens: list[_Token], index: int) -> str:
    """
    Classify a token as ``glued``, ``strong``, ``weak``, or ``none``.

    Strong tokens are TAC groups. Weak tokens (mixed letters and digits, or
    short upper-case words) only extend a run that holds a strong token. A
    glued token (``KJFK121151Z...``) is report text on its own.

    Parameters
    ----------
    tokens : list of _Token
        All tokens.
    index : int
        Token index.

    Returns
    -------
    str
        Token class.
    """
    text = tokens[index].text
    if _GLUED_RE.search(text):
        return "glued"
    if _STRONG_RE.fullmatch(text) or _is_icao_near_report(tokens, index):
        return "strong"
    if _WEAK_RE.fullmatch(text) or _UPPER_RE.fullmatch(text):
        return "weak"
    return "none"


def _report_spans(tokens: list[_Token]) -> list[tuple[int, int]]:
    """
    Spans of runs of 2+ TAC-like tokens holding a strong token, and glued tokens.

    Parameters
    ----------
    tokens : list of _Token
        All tokens.

    Returns
    -------
    list of tuple
        ``(start, end)`` offsets to replace.
    """
    spans: list[tuple[int, int]] = []
    run: list[tuple[int, str]] = []
    kinds = [_kind(tokens, i) for i in range(len(tokens))]
    for index, kind in enumerate([*kinds, "none"]):
        if kind != "none":
            run.append((index, kind))
            continue
        found = {k for _, k in run}
        if "glued" in found or ("strong" in found and len(run) >= 2):
            spans.append((tokens[run[0][0]].start, tokens[run[-1][0]].end))
        run = []
    return spans


def scrub_report_text(text: str) -> str:
    """
    Replace runs of TAC-like tokens with ``[report text removed]``.

    Parameters
    ----------
    text : str
        Text after the personal-data passes.

    Returns
    -------
    str
        Text without report text.

    Examples
    --------
    >>> scrub_report_text("bad metar kjfk 121151z 18010kt here")
    'bad [report text removed] here'
    """
    out = text
    for start, end in reversed(_report_spans(_tokens(_probe(text)))):
        out = f"{out[:start]}{TAC_MARK}{out[end:]}"
    return out


def scrub_text(text: str) -> str:
    """
    Scrub URLs, tokens, email addresses, home directories, and report text.

    Parameters
    ----------
    text : str
        Raw message or stack.

    Returns
    -------
    str
        Scrubbed text.

    Examples
    --------
    >>> scrub_text("ops (at) example [dot] org saw METAR KJFK 121151Z")
    '[email] saw [report text removed]'
    """
    out = normalize(text)
    out = _USERINFO_RE.sub(r"\g<scheme>", out)
    out = _QUERY_RE.sub("", out)
    out = _BEARER_RE.sub(f"Bearer {TOKEN_MARK}", out)
    out = _JWT_RE.sub(TOKEN_MARK, out)
    out = _SECRET_RE.sub(rf"\g<key>\g<sep>{TOKEN_MARK}", out)
    out = _EMAIL_RE.sub(EMAIL_MARK, out)
    out = _EMAIL_WORDS_RE.sub(EMAIL_MARK, out)
    out = _HOME_RE.sub(rf"\g<root>{USER_MARK}", out)
    out = scrub_report_text(out)
    return _STATION_RE.sub(rf"\g<lead>{STATION_MARK}", out)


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
