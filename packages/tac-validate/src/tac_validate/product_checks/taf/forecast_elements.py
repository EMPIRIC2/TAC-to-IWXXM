"""Checks for the TAF groups TX, TN, CAVOK, NSC, NSW and VV///."""

from __future__ import annotations

from tac_validate.models import Issue
from tac_validate.product_checks.cloud_tokens import emit_nsc_layer_exclusivity
from tac_validate.product_checks.issues import add_token_issue
from tac_validate.product_checks.patterns import TAF_FM, TAF_PROB, TAF_TX_TN

# These stations put TX/TN after the change groups: a note there, an error elsewhere.
_TX_TN_AFTER_CHANGE_STATIONS = frozenset(
    {"KBIX", "KCVS", "KDOV", "KGRK", "KNID", "KNYL", "KPOE", "KSZL", "SEQM", "SKBO", "SKBQ", "SVMI"}
)


def _taf_first_change_index(tokens: list[str]) -> int | None:
    """Return the place of the first change group, or None."""
    for i, tok in enumerate(tokens):
        if tok in {"BECMG", "TEMPO"} or TAF_FM.fullmatch(tok) or TAF_PROB.fullmatch(tok):
            return i
    return None


def check_taf_forecast_elements(
    issues: list[Issue],
    *,
    tokens: list[str],
    product: str,
    core: str,
    body_start: int,
    body_end: int,
) -> None:
    """Add the issues of TX, TN, CAVOK, NSC, NSW and VV///.

    Examples
    --------
    >>> issues = []
    >>> check_taf_forecast_elements(issues, tokens=['TAF', 'KJFK', 'CAVOK'], product='TAF', core='TAF KJFK CAVOK', body_start=0, body_end=14)
    >>> [issue.code for issue in issues]
    ['CAVOK_PRESENT']
    """
    change_i = _taf_first_change_index(tokens)
    tx_tn_toks = [(i, t) for i, t in enumerate(tokens) if TAF_TX_TN.fullmatch(t)]
    if tx_tn_toks:
        on_change = any(change_i is not None and i >= change_i for i, _t in tx_tn_toks)
        first_tok = tx_tn_toks[0][1]
        # The station follows TAF, or TAF and one AMD or COR.
        station = next((t for t in tokens[1:3] if t not in {"AMD", "COR"}), None)
        if on_change and station not in _TX_TN_AFTER_CHANGE_STATIONS:
            add_token_issue(
                issues,
                code="INVALID_TX_TN",
                message=f"{product} TX/TN allowed on base forecast only - research T3",
                core=core,
                body_start=body_start,
                body_end=body_end,
                token=first_tok,
            )
        else:
            placement = "after change groups" if on_change else "on base"
            add_token_issue(
                issues,
                code="TX_TN_PRESENT",
                message=f"{product} TX/TN temperature forecasts {placement} - research T3",
                core=core,
                body_start=body_start,
                body_end=body_end,
                token=first_tok,
            )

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
            code="VV_OMIT",
            message=f"{product} VV/// - omit verticalVisibility without nilReason - research T3",
            core=core,
            body_start=body_start,
            body_end=body_end,
            token="VV///",
        )
