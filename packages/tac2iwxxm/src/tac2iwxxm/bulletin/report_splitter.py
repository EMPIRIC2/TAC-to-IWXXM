"""Split a bulletin into its reports."""

from __future__ import annotations

import re

from tac2iwxxm.bulletin.errors import BulletinSplitError
from tac2iwxxm.bulletin.heading import parse_ahl
from tac2iwxxm.bulletin.patterns import AHL_LINE
from tac2iwxxm.bulletin.report_patterns import PRODUCT_BODY_RE, PRODUCT_TT
from tac2iwxxm.bulletin.sigmet_reports import find_sigmet_reports
from tac2iwxxm.models import BulletinMeta, BulletinSplit


def _is_kept_sigmet_report(report: str) -> bool:
    """
    Return True when a candidate body is a FIR, CONVECTIVE, or domestic WS SIGMET.

    Parameters
    ----------
    report : str
        Candidate TAC report text.

    Returns
    -------
    bool
        True for multi-FIR / FIR ``SIGMET``, US ``CONVECTIVE SIGMET``, or US
        domestic non-convective ``SIGMET … VALID UNTIL`` bodies.
    """
    return bool(
        re.match(r"^(?:[A-Z]{4}\s+)+SIGMET\s+", report, re.IGNORECASE)
        or re.search(r"(?i)(?:^|\n)CONVECTIVE\s+SIGMET\s+", report)
        or re.search(
            r"(?i)(?:^|\n)SIGMET\s+(?:[A-Z]+\s+\d+|[A-Z]?\d+)\s+VALID\s+UNTIL\b",
            report,
        )
    )


def split_bulletin(text: str, *, product: str = "METAR") -> BulletinSplit:
    """
    Parse a WMO AHL bulletin and return ordered TAC report strings.

    Parameters
    ----------
    text : str
        Full bulletin text including the AHL line and one or more TAC reports.

    product : str, optional
        Product hint selecting the AHL dialect (``METAR``, ``SPECI``, ``TAF``,
        ``SIGMET`` for WS/WV/WC, ``AIRMET`` for WA, ``VAA`` for FV, ``TCA``
        for FK, or ``SWXA`` for FN).

    Returns
    -------
    BulletinSplit
        AHL metadata plus the list of TAC reports.

    Raises
    ------
    BulletinSplitError
        When the AHL cannot be parsed (``bulletin_split_failed`` / ``invalid_bbb``)
        or no reports are found after a valid AHL (``empty_bulletin``).
    """
    product_key = product.strip().upper()
    allowed_tt = PRODUCT_TT.get(product_key)
    body_re = PRODUCT_BODY_RE.get(product_key)
    if allowed_tt is None or body_re is None:
        raise BulletinSplitError(
            "bulletin_split_failed",
            f"Unsupported product for bulletin split: {product!r}",
        )

    # Locate first AHL-shaped line, then validate via parse_ahl (strict BBB)
    ahl_match = None
    for line in text.splitlines():
        stripped = line.strip()
        if not stripped:
            continue
        if AHL_LINE.match(stripped):
            ahl_match = stripped
            break
    if ahl_match is None:
        raise BulletinSplitError(
            "bulletin_split_failed",
            "Cannot parse WMO AHL header for bulletin split",
        )

    parts = parse_ahl(ahl_match)
    if parts.tt not in allowed_tt:
        raise BulletinSplitError(
            "bulletin_split_failed",
            f"AHL T1T2 {parts.tt!r} does not match product {product_key!r}",
        )

    # Only scan TAC reports after the AHL so pre-header noise cannot inflate the bulletin
    ahl_pos = text.find(ahl_match)
    body_text = text[ahl_pos + len(ahl_match) :]
    if product_key == "SIGMET":
        reports = find_sigmet_reports(body_text)
    else:
        reports = [m.group(0).strip() for m in body_re.finditer(body_text)]
    if not reports:
        raise BulletinSplitError(
            "empty_bulletin",
            "No TAC reports found after AHL header",
        )

    if product_key == "SPECI":
        reports = [r for r in reports if r.upper().startswith("SPECI")]
    elif product_key == "METAR":
        reports = [r for r in reports if r.upper().startswith("METAR")]
    elif product_key == "TAF":
        reports = [r for r in reports if r.startswith("TAF")]
    elif product_key == "SIGMET":
        # Keep FIR / multi-FIR, CONVECTIVE, and domestic WS SIGMET; reject misrouted advisories.
        reports = [r for r in reports if _is_kept_sigmet_report(r)]
    elif product_key == "AIRMET":
        reports = [r for r in reports if re.match(r"^[A-Z]{4}\s+AIRMET\s+", r, re.IGNORECASE)]
    elif product_key == "VAA":
        reports = [r for r in reports if re.match(r"^VA\s+ADVISORY\b", r, re.IGNORECASE)]
    elif product_key == "TCA":
        reports = [r for r in reports if re.match(r"^TC\s+ADVISORY\b", r, re.IGNORECASE)]
    elif product_key == "SWXA":
        reports = [r for r in reports if re.match(r"^SWX\s+ADVISORY\b", r, re.IGNORECASE)]
    elif product_key == "VONA":
        reports = [r for r in reports if re.match(r"^VONA\b", r, re.IGNORECASE)]

    if not reports:
        raise BulletinSplitError(
            "empty_bulletin",
            f"No {product_key} TAC reports found after AHL header",
        )

    meta = BulletinMeta(
        ahl=parts.ahl,
        report_count=len(reports),
        tt=parts.tt,
        aa=parts.aa,
        cccc=parts.cccc,
        yygggg=parts.yygggg,
        bbb=parts.bbb,
        ii=parts.ii,
        report_status=parts.report_status,
    )
    return BulletinSplit(meta=meta, reports=reports)


__all__ = ["split_bulletin"]
