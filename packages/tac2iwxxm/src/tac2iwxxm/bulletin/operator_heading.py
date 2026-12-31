"""Find or add the heading of a text that an operator pasted."""

from __future__ import annotations

import re

from tac2iwxxm.bulletin.errors import BulletinSplitError
from tac2iwxxm.bulletin.heading import format_ahl, parse_ahl, text_has_ahl


def apply_operator_ahl(text: str, ahl: str | None) -> str:
    """
    Prefix a validated operator AHL when ``text`` has no heading.

    Parameters
    ----------
    text : str
        Bulletin or TAC body (may already include an AHL).
    ahl : str | None
        Operator-supplied AHL line. Empty or None leaves ``text`` unchanged.

    Returns
    -------
    str
        Text ready for :func:`split_bulletin`. Embedded AHL wins over operator AHL.

    Raises
    ------
    BulletinSplitError
        When ``ahl`` is non-empty but cannot be parsed.
    """
    body = text or ""
    ahl_raw = (ahl or "").strip()
    if not ahl_raw:
        return body
    parts = parse_ahl(ahl_raw)
    if text_has_ahl(body):
        return body
    stripped = body.lstrip()
    if not stripped:
        return parts.ahl
    return f"{parts.ahl}\n{stripped}"


_OBS_ZULU = re.compile(
    r"^(?:METAR|SPECI|TAF)\s+(?:(?:AMD|COR)\s+)?[A-Z][A-Z0-9]{3}\s+(\d{6})Z\b",
    re.IGNORECASE | re.MULTILINE,
)


_AHL_SHAPED = re.compile(
    r"^[A-Z]{2}[A-Z]{2}\d{2}\s+[A-Z]{4}\s+\d",
    re.IGNORECASE,
)


_BULLETIN_ID = re.compile(r"^[A-Z]{4}\d{2}$")
_ISSUING_CENTER = re.compile(r"^[A-Z]{4}$")


def normalize_ahl_line(line: str) -> str:
    """
    Collapse whitespace and uppercase an operator AHL candidate line.

    Parameters
    ----------
    line : str
        Raw heading fragment.

    Returns
    -------
    str
        Single-space normalized heading text.
    """
    return " ".join((line or "").strip().upper().split())


def _first_nonempty_line(text: str) -> tuple[str, int]:
    """
    Return the first non-blank line and its start index in ``text``.

    Parameters
    ----------
    text : str
        Bulletin or paste text.

    Returns
    -------
    tuple[str, int]
        Stripped line content and character offset of its first non-space character.
    """
    offset = 0
    for line in text.splitlines(keepends=True):
        content = line.rstrip("\r\n")
        stripped = content.strip()
        if stripped:
            lead = len(content) - len(content.lstrip(" \t"))
            return stripped, offset + lead
        offset += len(line)
    return "", offset


def _body_after_first_line(text: str) -> str:
    """
    Return ``text`` with the first non-blank line removed.

    Parameters
    ----------
    text : str
        Bulletin or paste text.

    Returns
    -------
    str
        Remaining lines joined and stripped.
    """
    seen = False
    kept: list[str] = []
    for line in text.splitlines():
        if not seen and line.strip():
            seen = True
            continue
        kept.append(line)
    return "\n".join(kept).strip()


def _observation_yygggg(text: str) -> str | None:
    """
    Extract the ``YYGGgg`` group from the first METAR/SPECI/TAF observation line.

    Parameters
    ----------
    text : str
        TAC body used for day/time inference.

    Returns
    -------
    str | None
        Six-digit ``YYGGgg`` when present and numeric; otherwise ``None``.
    """
    match = _OBS_ZULU.search(text or "")
    if match is None:
        return None
    yygggg = match.group(1)
    return yygggg if len(yygggg) == 6 and yygggg.isdigit() else None


def _try_parse_normalized_line(line: str) -> str | None:
    """
    Normalize ``line`` and return a canonical AHL string when parsing succeeds.

    Parameters
    ----------
    line : str
        Raw heading candidate.

    Returns
    -------
    str | None
        Canonical AHL from :func:`format_ahl`, or ``None`` when parsing fails.
    """
    normalized = normalize_ahl_line(line)
    if not normalized:
        return None
    try:
        parts = parse_ahl(normalized)
    except BulletinSplitError:
        return None
    return format_ahl(parts)


def infer_operator_ahl(
    text: str,
    *,
    product: str = "",
    bulletin_id: str | None = None,
    issuing_center: str | None = None,
) -> str | None:
    """
    Infer a valid WMO AHL line from bulletin text and optional operator fields.

    Parameters
    ----------
    text : str
        TAC paste or bulletin fragment.
    product : str
        Selected convert product (unused when inference succeeds from a line).
    bulletin_id : str | None
        Optional TTAAii from the Conversion parameters bar.
    issuing_center : str | None
        Optional CCCC from the Conversion parameters bar.

    Returns
    -------
    str | None
        Normalized AHL line, or None when nothing reliable can be built.
    """
    _ = product  # reserved for future product-aware TT hints
    first, _ = _first_nonempty_line(text or "")
    from_line = _try_parse_normalized_line(first) if first else None
    if from_line:
        return from_line

    bid = normalize_ahl_line(bulletin_id or "").replace(" ", "")
    cccc = normalize_ahl_line(issuing_center or "").replace(" ", "")
    yygggg = _observation_yygggg(text or "")

    if _BULLETIN_ID.match(bid) and _ISSUING_CENTER.match(cccc) and yygggg:
        candidate = f"{bid} {cccc} {yygggg}"
        return _try_parse_normalized_line(candidate)

    return None


def prepare_text_with_operator_ahl(text: str, operator_ahl: str | None) -> str:
    """
    Prepare TAC/bulletin text for split/convert using an operator AHL.

    When the opening line is AHL-shaped but invalid, it is removed before prefixing
    the validated operator heading. Embedded valid headings are left unchanged.

    Parameters
    ----------
    text : str
        Operator paste.
    operator_ahl : str | None
        Validated operator AHL line.

    Returns
    -------
    str
        Text ready for :func:`apply_operator_ahl` / :func:`split_bulletin`.
    """
    ahl_raw = normalize_ahl_line(operator_ahl or "")
    if not ahl_raw:
        return text or ""
    parts = parse_ahl(ahl_raw)
    ahl_line = format_ahl(parts)
    body = text or ""
    first, _ = _first_nonempty_line(body)
    if first and _AHL_SHAPED.match(normalize_ahl_line(first)):
        body = _body_after_first_line(body)
    return apply_operator_ahl(body, ahl_line)


__all__ = ["apply_operator_ahl", "infer_operator_ahl", "normalize_ahl_line", "prepare_text_with_operator_ahl"]
