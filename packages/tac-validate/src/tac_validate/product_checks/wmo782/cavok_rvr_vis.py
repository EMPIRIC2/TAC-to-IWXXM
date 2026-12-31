"""CAVOK, RVR, and visibility combination checks (WMO-No. 782)."""

from __future__ import annotations

import re

from tac_validate.models import Issue
from tac_validate.product_checks.issues import add_token_issue
from tac_validate.product_checks.patterns import RVR, RVR_RUNWAY_STATE, VIS_SOLIDUS
from tac_validate.product_checks.wmo782.group_values import RVR_TOKEN, rvr_value_on_scale


def check_cavok_rvr_vis(
    obs: list[str],
    *,
    product: str,
    core: str,
    body_start: int,
    body_end: int,
    is_auto: bool,
) -> list[Issue]:
    """Check CAVOK beside RVR, the RVR groups, and visibility that is missing or NDV.

    Examples
    --------
    >>> report = 'CAVOK R04/0376'
    >>> [issue.code for issue in check_cavok_rvr_vis(report.split(), product="METAR", core=report, body_start=0, body_end=14, is_auto=False)]
    ['CAVOK_EXCLUDES_RVR', 'RVR_SCALE_STEP']
    """
    issues: list[Issue] = []

    if "CAVOK" in obs and any(RVR.match(t) for t in obs):
        add_token_issue(
            issues,
            code="CAVOK_EXCLUDES_RVR",
            message=f"{product} CAVOK present with RVR groups",
            core=core,
            token="CAVOK",
            body_start=body_start,
            body_end=body_end,
            location="cavok",
        )

    # 9999 + NSC/NCD is the boundary case where CAVOK would replace those groups.
    if "CAVOK" not in obs and "9999" in obs and any(t in {"NSC", "NCD"} for t in obs):
        add_token_issue(
            issues,
            code="CAVOK_NSC_BOUNDARY",
            message=f"{product} uses 9999 with NSC or NCD when CAVOK would replace visibility, weather, and cloud",
            core=core,
            token="9999",
            body_start=body_start,
            body_end=body_end,
            location="cavok",
        )

    for tok in obs:
        if VIS_SOLIDUS.fullmatch(tok) and not is_auto:
            add_token_issue(
                issues,
                code="VISIBILITY_MISSING_AS_SOLIDUS",
                message=f"{product} encodes missing or temporarily incorrect visibility as {tok}",
                core=core,
                token=tok,
                body_start=body_start,
                body_end=body_end,
                location="visibility",
            )
            break
    if "NDV" in obs and not is_auto:
        add_token_issue(
            issues,
            code="NDV_REQUIRES_AUTO",
            message=f"{product} NDV directional-visibility marker without AUTO",
            core=core,
            token="NDV",
            body_start=body_start,
            body_end=body_end,
            location="visibility",
        )

    rvr_tokens = [t for t in obs if RVR.match(t) and not RVR_RUNWAY_STATE.fullmatch(t)]
    if len(rvr_tokens) > 4:
        add_token_issue(
            issues,
            code="RVR_MAX_GROUPS",
            message=f"{product} includes more than four RVR groups",
            core=core,
            token=rvr_tokens[4],
            body_start=body_start,
            body_end=body_end,
            location="rvr",
        )
    for tok in rvr_tokens:
        if re.search(r"/{4,5}", tok):
            add_token_issue(
                issues,
                code="RVR_MISSING_AS_SOLIDUS",
                message=f"{product} encodes missing RVR digits with solidi in {tok!r}",
                core=core,
                token=tok,
                body_start=body_start,
                body_end=body_end,
                location="rvr",
            )
        parsed = RVR_TOKEN.fullmatch(tok)
        if parsed is None:
            continue
        tend = parsed.group("tend") or ""
        if tend and tend.lstrip("/") not in {"U", "D", "N"}:
            add_token_issue(
                issues,
                code="RVR_TENDENCY_FORMAT",
                message=f"{product} RVR tendency must be U, D, or N when a tendency is reported",
                core=core,
                token=tok,
                body_start=body_start,
                body_end=body_end,
                location="rvr",
            )
        body_v = parsed.group("body")
        if body_v and body_v != "/////" and not rvr_value_on_scale(body_v):
            add_token_issue(
                issues,
                code="RVR_SCALE_STEP",
                message=f"{product} RVR value does not follow the accepted reporting steps",
                core=core,
                token=tok,
                body_start=body_start,
                body_end=body_end,
                location="rvr",
            )
    return issues
