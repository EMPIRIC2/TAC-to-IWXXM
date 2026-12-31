"""Theme R8 of METAR and SPECI: NIL, AUTO, COR, trend words, RVR and wind form."""

from __future__ import annotations

from tac_validate.models import Issue
from tac_validate.product_checks.issues import add_token_issue
from tac_validate.product_checks.patterns import RVR, RVR_OK, RVR_RUNWAY_STATE, WIND
from tac_validate.product_checks.tokens import report_tokens

R8_CODES = frozenset(
    {
        "AUTO_PRESENT",
        "COR_PRESENT",
        "INVALID_NIL",
        "NIL_REPORT",
        "NOSIG_PRESENT",
        "TEMPO_PRESENT",
        "RVR_PRESENT",
        "INVALID_RVR",
        "INVALID_WIND",
        "WIND_VRB_OR_GUST",
    }
)


def _check_r8_pack(
    tokens: list[str],
    *,
    product: str,
    core: str,
    body_start: int,
    body_end: int,
) -> list[Issue]:
    """Note AUTO, COR and trend words, and check the form of RVR and wind."""
    issues: list[Issue] = []
    if "AUTO" in tokens:
        add_token_issue(
            issues,
            code="AUTO_PRESENT",
            message=f"{product} AUTO modifier present - research R8",
            core=core,
            body_start=body_start,
            body_end=body_end,
            token="AUTO",
        )
    if "COR" in tokens:
        add_token_issue(
            issues,
            code="COR_PRESENT",
            message=f"{product} COR modifier present - research R8",
            core=core,
            body_start=body_start,
            body_end=body_end,
            token="COR",
        )
    if "NOSIG" in tokens:
        add_token_issue(
            issues,
            code="NOSIG_PRESENT",
            message=f"{product} NOSIG trend present - research R8",
            core=core,
            body_start=body_start,
            body_end=body_end,
            token="NOSIG",
        )
    if "TEMPO" in tokens:
        add_token_issue(
            issues,
            code="TEMPO_PRESENT",
            message=f"{product} TEMPO trend present - research R8",
            core=core,
            body_start=body_start,
            body_end=body_end,
            token="TEMPO",
        )

    for tok in tokens:
        if not RVR.match(tok):
            continue
        # Bare R14R after WS is a wind-shear runway designator, not an RVR group.
        # True RVR always has '/' after the runway (R14R/P2000N).
        if "/" not in tok:
            continue
        if RVR_RUNWAY_STATE.fullmatch(tok):
            continue
        if RVR_OK.fullmatch(tok):
            add_token_issue(
                issues,
                code="RVR_PRESENT",
                message=f"{product} RVR group {tok!r} present - research R8",
                core=core,
                body_start=body_start,
                body_end=body_end,
                token=tok,
            )
        else:
            add_token_issue(
                issues,
                code="INVALID_RVR",
                message=f"{product} invalid RVR token {tok!r} - research R8",
                core=core,
                body_start=body_start,
                body_end=body_end,
                token=tok,
            )

    wind_tokens = [t for t in tokens if t == "CALM" or t.endswith(("KT", "MPS"))]
    bad_winds = [t for t in wind_tokens if not WIND.fullmatch(t)]
    good_winds = [t for t in wind_tokens if WIND.fullmatch(t)]
    for tok in bad_winds:
        add_token_issue(
            issues,
            code="INVALID_WIND",
            message=f"{product} invalid wind token {tok!r} - research R8",
            core=core,
            body_start=body_start,
            body_end=body_end,
            token=tok,
        )
    for tok in good_winds:
        if tok.startswith("VRB") or "G" in tok:
            add_token_issue(
                issues,
                code="WIND_VRB_OR_GUST",
                message=f"{product} wind {tok!r} uses VRB and/or gust - research R8",
                core=core,
                body_start=body_start,
                body_end=body_end,
                token=tok,
            )
            break
    return issues


def r8_nil_gate(tac_text: str, product: str) -> list[Issue] | None:
    """Return the issues of a NIL report, or None when the report is not NIL.

    Examples
    --------
    >>> [issue.code for issue in r8_nil_gate('METAR KJFK 121255Z NIL=', 'METAR') or []]
    ['NIL_REPORT']
    """
    start, end, core, tokens = report_tokens(tac_text)
    if "NIL" not in tokens:
        return None
    issues: list[Issue] = []
    if "AUTO" in tokens:
        add_token_issue(
            issues,
            code="AUTO_PRESENT",
            message=f"{product} AUTO modifier present - research R8",
            core=core,
            body_start=start,
            body_end=end,
            token="AUTO",
        )
    if "COR" in tokens:
        add_token_issue(
            issues,
            code="COR_PRESENT",
            message=f"{product} COR modifier present - research R8",
            core=core,
            body_start=start,
            body_end=end,
            token="COR",
        )
    trailing = tokens[tokens.index("NIL") + 1 :]
    if trailing:
        add_token_issue(
            issues,
            code="INVALID_NIL",
            message=f"{product} NIL must not include body groups - research R8",
            core=core,
            body_start=start,
            body_end=end,
            token="NIL",
        )
    else:
        add_token_issue(
            issues,
            code="NIL_REPORT",
            message=f"{product} NIL report - research R8",
            core=core,
            body_start=start,
            body_end=end,
            token="NIL",
        )
    return issues


def r8_modifiers(tac_text: str, product: str) -> list[Issue]:
    """Return the issues of a report that is not NIL.

    Examples
    --------
    >>> [issue.code for issue in r8_modifiers('METAR KJFK 121255Z AUTO 18008KT=', 'METAR')]
    ['AUTO_PRESENT']
    """
    start, end, core, tokens = report_tokens(tac_text)
    if "NIL" in tokens:
        return []
    return _check_r8_pack(
        tokens,
        product=product,
        core=core,
        body_start=start,
        body_end=end,
    )


def hatch_r8(tac_text: str, product: str) -> list[Issue]:
    """Run the whole theme from a detector pack.

    Examples
    --------
    >>> [issue.code for issue in hatch_r8('METAR KJFK 121255Z NIL=', 'METAR')]
    ['NIL_REPORT']
    """
    nil = r8_nil_gate(tac_text, product)
    if nil is not None:
        return nil
    return r8_modifiers(tac_text, product)
