"""METAR and SPECI groups CAVOK, NSC, NCD, NSW, VV/// and //, wind variation, and known typing errors."""

from __future__ import annotations

import re

from tac_validate.models import Issue
from tac_validate.product_checks.cloud_tokens import emit_nsc_layer_exclusivity
from tac_validate.product_checks.issues import add_token_issue, build_issue
from tac_validate.product_checks.patterns import WIND_DIR_VAR


def _observation_before_remark(core: str) -> str:
    """Return the text before RMK, or all of it when there is no remark."""
    remark = re.search(r"(?:^|\s)RMK(?:\s|$)", core)
    if remark is None:
        return core
    return core[: remark.start()]


def check_metar_speci_short_codes(
    tokens: list[str],
    *,
    product: str,
    core: str,
    body_start: int,
    body_end: int,
) -> list[Issue]:
    """Check CAVOK, NSC, NCD, NSW, VV///, //, wind variation and tokens known to be typing errors.

    Examples
    --------
    >>> report = 'METAR KJFK CAVOK'
    >>> [issue.code for issue in check_metar_speci_short_codes(report.split(), product="METAR", core=report, body_start=0, body_end=16)]
    ['CAVOK_PRESENT']
    """
    issues: list[Issue] = []
    if "CAVOK" in tokens:
        add_token_issue(
            issues,
            code="CAVOK_PRESENT",
            message=f"{product} CAVOK present - research T3 / S1",
            core=core,
            body_start=body_start,
            body_end=body_end,
            token="CAVOK",
        )
    if "NSC" in tokens:
        add_token_issue(
            issues,
            code="NSC_PRESENT",
            message=f"{product} NSC present - research T3 / S1",
            core=core,
            body_start=body_start,
            body_end=body_end,
            token="NSC",
        )
        emit_nsc_layer_exclusivity(
            issues,
            product=product,
            tokens=tokens,
            core=core,
            body_start=body_start,
            body_end=body_end,
        )
    if re.search(r"(?<![A-Z0-9])NCD(?![A-Z0-9])", _observation_before_remark(core)):
        add_token_issue(
            issues,
            code="NCD_PRESENT",
            message=f"{product} NCD present - research S1",
            core=core,
            body_start=body_start,
            body_end=body_end,
            token="NCD",
        )
    if "NSW" in tokens:
        add_token_issue(
            issues,
            code="NSW_PRESENT",
            message=f"{product} NSW present - research T3 / S1",
            core=core,
            body_start=body_start,
            body_end=body_end,
            token="NSW",
        )
    if "VV///" in tokens:
        add_token_issue(
            issues,
            code="VV_NOT_OBSERVABLE",
            message=f"{product} VV/// - verticalVisibility nil notObservable - research S1",
            core=core,
            body_start=body_start,
            body_end=body_end,
            token="VV///",
        )
    if "//" in tokens:
        add_token_issue(
            issues,
            code="WX_NOT_OBSERVABLE",
            message=f"{product} present weather // - nil notObservable - research S1",
            core=core,
            body_start=body_start,
            body_end=body_end,
            token="//",
        )
    for tok in tokens:
        if WIND_DIR_VAR.fullmatch(tok):
            add_token_issue(
                issues,
                code="WIND_DIR_VARIATION",
                message=f"{product} wind direction variation {tok!r} - research S1",
                core=core,
                body_start=body_start,
                body_end=body_end,
                token=tok,
            )
            break
    issues.extend(
        build_issue(
            "MALFORMED_SOURCE_TOKEN",
            f"{product} looks like a source typo or garbled group {tok!r}",
            start=body_start,
            end=body_end,
            location="body",
        )
        for tok in tokens
        if tok in {"CABOK", "/R10/", "A02"} or re.fullmatch(r"T\d{10}", tok) or re.fullmatch(r"RAEMM[A-Z]?\d*", tok)
    )
    return issues
