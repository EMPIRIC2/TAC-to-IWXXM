"""Theme R5 of METAR and SPECI: remarks of the United States."""

from __future__ import annotations

from tac_validate.models import Issue
from tac_validate.product_checks.issues import add_token_issue
from tac_validate.product_checks.patterns import RMK_P_OK, RMK_PK_VAL, RMK_SLP_OK, RMK_T_OK
from tac_validate.product_checks.tokens import report_tokens

R5_CODES = frozenset({"INVALID_REMARK"})


def _check_us_remarks(
    tokens: list[str],
    *,
    product: str,
    core: str,
    body_start: int,
    body_end: int,
) -> list[Issue]:
    """Check the form of the SLP, P, T and PK WND remarks."""
    if "RMK" not in tokens:
        return []
    rmk_i = tokens.index("RMK")
    remark = tokens[rmk_i + 1 :]
    issues: list[Issue] = []
    i = 0
    while i < len(remark):
        tok = remark[i]
        if RMK_SLP_OK.fullmatch(tok):
            i += 1
            continue
        if tok.startswith("SLP") and tok[3:].isdigit():
            add_token_issue(
                issues,
                code="INVALID_REMARK",
                message=f"{product} malformed remark {tok!r} (SLP needs 3 digits)",
                core=core,
                body_start=body_start,
                body_end=body_end,
                token=tok,
                location="remark",
            )
            i += 1
            continue
        if RMK_P_OK.fullmatch(tok):
            i += 1
            continue
        if len(tok) > 1 and tok[0] == "P" and tok[1:].isdigit():
            add_token_issue(
                issues,
                code="INVALID_REMARK",
                message=f"{product} malformed remark {tok!r} (P precip needs 4 digits)",
                core=core,
                body_start=body_start,
                body_end=body_end,
                token=tok,
                location="remark",
            )
            i += 1
            continue
        if RMK_T_OK.fullmatch(tok):
            i += 1
            continue
        if len(tok) > 1 and tok[0] == "T" and tok[1:].isdigit():
            add_token_issue(
                issues,
                code="INVALID_REMARK",
                message=f"{product} malformed remark {tok!r} (T tenths needs 8 digits)",
                core=core,
                body_start=body_start,
                body_end=body_end,
                token=tok,
                location="remark",
            )
            i += 1
            continue
        if tok == "PK":
            has_wnd = i + 1 < len(remark) and remark[i + 1] == "WND"
            has_val = has_wnd and i + 2 < len(remark) and RMK_PK_VAL.fullmatch(remark[i + 2])
            if has_val:
                i += 3
                continue
            span_tok = "WND" if has_wnd else "PK"
            add_token_issue(
                issues,
                code="INVALID_REMARK",
                message=f"{product} malformed remark PK WND (need dddss/tt)",
                core=core,
                body_start=body_start,
                body_end=body_end,
                token=span_tok,
                location="remark",
            )
            if has_wnd:
                i += 2
            else:
                i += 1
            continue
        i += 1

    return issues


def r5_remarks(tac_text: str, product: str) -> list[Issue]:
    """Check the remarks after RMK.

    Examples
    --------
    >>> [issue.code for issue in r5_remarks('METAR KJFK 121255Z 18008KT RMK SLP17=', 'METAR')]
    ['INVALID_REMARK']
    """
    start, end, core, tokens = report_tokens(tac_text)
    return _check_us_remarks(
        tokens,
        product=product,
        core=core,
        body_start=start,
        body_end=end,
    )


def hatch_r5(tac_text: str, product: str) -> list[Issue]:
    """Run the whole theme from a detector pack.

    Examples
    --------
    >>> [issue.code for issue in hatch_r5('METAR KJFK 121255Z 18008KT RMK PK=', 'METAR')]
    ['INVALID_REMARK']
    """
    return r5_remarks(tac_text, product)


def hatch_r5_pk_wind(tac_text: str, product: str) -> list[Issue]:
    """Check only PK WND; the pack checks SLP, P and T by pattern.

    Examples
    --------
    >>> [issue.code for issue in hatch_r5_pk_wind('METAR KJFK 121255Z 18008KT RMK PK WND=', 'METAR')]
    ['INVALID_REMARK']
    """
    start, end, core, tokens = report_tokens(tac_text)
    if "RMK" not in tokens:
        return []
    remark = tokens[tokens.index("RMK") + 1 :]
    issues: list[Issue] = []
    for i, tok in enumerate(remark):
        if tok != "PK":
            continue
        has_wnd = remark[i + 1 : i + 2] == ["WND"]
        if has_wnd and any(RMK_PK_VAL.fullmatch(value) for value in remark[i + 2 : i + 3]):
            continue
        add_token_issue(
            issues,
            code="INVALID_REMARK",
            message=f"{product} malformed remark PK WND (need dddss/tt)",
            core=core,
            body_start=start,
            body_end=end,
            token="WND" if has_wnd else "PK",
            location="remark",
        )
    return issues
