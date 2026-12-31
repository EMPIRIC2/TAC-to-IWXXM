"""Public ``lint()`` entrypoint for TAC parse gate + rule pack."""

from __future__ import annotations

import re
from collections.abc import Sequence

from msgspec.structs import replace

from tac_validate.ahl import lint_ahl_bulletin, looks_like_ahl
from tac_validate.match_port import DecodeMatch, MatchPort, match_port_spans, spans_from_port
from tac_validate.models import LintReport
from tac_validate.policy import apply_policy_to_report
from tac_validate.products import PRODUCTS
from tac_validate.profiles import PROFILE_ANNEX3, normalize_profile
from tac_validate.quality_policy_bind import resolve_tac_quality_policy_id
from tac_validate.rules import check_parse_gate, check_product_rules

_TAF_ICAO_RE = re.compile(r"(?is)^\s*TAF(?:\s+(?:AMD|COR))?\s+([A-Z][A-Z0-9]{3})\b")
_METAR_SPECI_ICAO_RE = re.compile(r"(?is)^\s*(?:METAR|SPECI)(?:\s+COR)?\s+([A-Z][A-Z0-9]{3})\b")


def _lint_tac_report(
    tac_text: str,
    product: str,
) -> LintReport:
    """
    Internal helper ``_lint_tac_report``.

    Parameters
    ----------
    tac_text : object
        Argument ``tac_text``.
    product : object
        Argument ``product``.

    Returns
    -------
    object
        Return value.
    """
    product_u = product.upper()
    issues, fixes = check_parse_gate(tac_text, product_u)
    if not any(i.severity == "error" for i in issues):
        issues.extend(check_product_rules(tac_text, product_u))
    ok = not any(i.severity == "error" for i in issues)
    return LintReport(ok=ok, product=product_u, issues=issues, fixes=fixes)


def lint(
    tac_text: str,
    *,
    product: str = "METAR",
    profile: str = PROFILE_ANNEX3,
    match_port: MatchPort | Sequence[DecodeMatch] | None = None,
) -> LintReport:
    """
    Lint TAC text for ``product`` using the shared rule-pack skeleton.

    When ``tac_text`` starts with a WMO AHL, the heading is treated as
    communications format and each contained report is linted as ``product``.

    Parameters
    ----------
    tac_text : str
        TAC report, fragment, or WMO AHL bulletin.

    product : str, optional
        One of AIRMET, METAR, SIGMET, SPECI, TAF, VAA, TCA, SWXA, VONA. By default ``'METAR'``.

    profile : str, optional
        ``annex3`` (default) or ``ICAO_2025``.

    match_port : MatchPort or Sequence[DecodeMatch] or None, optional
        Optional decode spans. ``None`` keeps the TAC scan. An empty sequence
        makes annex3 METAR theme packs emit ``MISSING_DECODE_MATCH``. By default ``None``.

    Returns
    -------
    LintReport
        ``ok`` is ``False`` when any error-severity issue is present.
        Optional ``fixes`` may suggest repairs (Q9=C).

    Raises
    ------
    ValueError
        Unsupported profile name.
    """
    profile_l = normalize_profile(profile)
    product_u = product.upper()
    spans = spans_from_port(match_port)
    token = match_port_spans.set(spans) if spans is not None else None
    try:
        if looks_like_ahl(tac_text):
            report = lint_ahl_bulletin(
                tac_text,
                product=product_u,
                lint_report=_lint_tac_report,
            )
        else:
            report = _lint_tac_report(tac_text, product_u)
        return replace(report, profile=profile_l)
    finally:
        if token is not None:
            match_port_spans.reset(token)


def extract_station_icao(tac_text: str, product: str) -> str | None:
    """
    Return the station ICAO from METAR, SPECI, or TAF text when present.

    Parameters
    ----------
    tac_text : str
        TAC text.
    product : str
        Product id.

    Returns
    -------
    str | None
        Four-letter ICAO, or ``None``.
    """
    product_u = product.upper()
    text = tac_text or ""
    if product_u == "TAF":
        matched = _TAF_ICAO_RE.match(text)
    elif product_u in {"METAR", "SPECI"}:
        matched = _METAR_SPECI_ICAO_RE.match(text)
    else:
        return None
    if matched is None:
        return None
    return matched.group(1).upper()


def lint_with_profile(
    tac_text: str,
    *,
    product: str = "METAR",
    profile: str = PROFILE_ANNEX3,
    tac_policy: str | None = None,
    match_port: MatchPort | Sequence[DecodeMatch] | None = None,
    apply_policy: bool = True,
) -> LintReport:
    """
    Lint, then apply the TAC policy of the product.

    Parameters
    ----------
    tac_text : str
        TAC text.
    product : str, optional
        Product id. By default ``METAR``.
    profile : str, optional
        ``annex3`` or ``ICAO_2025``. By default ``annex3``.
    tac_policy : str or None, optional
        Optional TAC quality policy id override.
    match_port : MatchPort or Sequence[DecodeMatch] | None, optional
        Optional decode spans.
    apply_policy : bool, optional
        When True (default), apply the bound policy.

    Returns
    -------
    LintReport
        Policy-adjusted lint report.
    """
    report = lint(tac_text, product=product, profile=profile, match_port=match_port)
    if not apply_policy:
        return report
    policy_id = resolve_tac_quality_policy_id(product=product, tac_policy=tac_policy)
    return apply_policy_to_report(report, policy_id, profile=report.profile)


__all__ = [
    "PRODUCTS",
    "extract_station_icao",
    "lint",
    "lint_with_profile",
]
