"""Checklist for a space weather advisory (SWXA)."""

from __future__ import annotations

import re

from tac_validate import membership
from tac_validate.issue_registry import issue_from
from tac_validate.models import Issue
from tac_validate.product_checks.issues import build_issue
from tac_validate.product_checks.patterns import (
    DTG_LINE,
    NO_SWX_EXP,
    NXT_ADVISORY_LINE,
    OBS_SWX_LINE,
    RMK_LINE,
    SWX_EFFECT_LINE,
    SWX_EFFECT_PREFIX,
    SWXC_LINE,
)
from tac_validate.product_checks.tokens import body_span


def _check_swxa_spacewx_membership(body: str, *, start: int) -> list[Issue]:
    """Check that the WMO list has the space weather effect and its severity."""
    issues: list[Issue] = []
    effect_m = SWX_EFFECT_LINE.search(body)
    if effect_m is None:
        return issues
    effect_raw = effect_m.group(1).strip().rstrip("=")
    effect_key = " ".join(effect_raw.upper().split())
    prefix = SWX_EFFECT_PREFIX.get(effect_key)
    e_start, e_end = start + effect_m.start(1), start + effect_m.end(1)
    if prefix is None:
        issues.append(
            issue_from(
                "VALUE_NOT_LISTED",
                token=effect_raw,
                start=e_start,
                end=e_end,
                location="effect",
            )
        )
        return issues
    obs_m = OBS_SWX_LINE.search(body)
    severity: str | None = None
    if obs_m is not None:
        obs_upper = obs_m.group(1).upper()
        if re.search(r"\bSEV\b", obs_upper):
            severity = "SEV"
        elif re.search(r"\bMOD\b", obs_upper):
            severity = "MOD"
    if severity is None:
        return issues
    notation = f"{prefix}_{severity}"
    if not membership.is_member("spacewx_phenomena", notation):
        issues.append(
            issue_from(
                "VALUE_NOT_LISTED",
                token=notation,
                start=e_start,
                end=e_end,
                location="effect",
            )
        )
    return issues


def check_swxa(tac: str) -> list[Issue]:
    r"""Run every SWXA check on one advisory.

    Examples
    --------
    >>> [issue.code for issue in check_swxa('SWX ADVISORY\nSWXC: DONLON\n')]
    ['MISSING_DTG']
    """
    start, end, body = body_span(tac)
    issues: list[Issue] = []
    if not DTG_LINE.search(body):
        issues.append(
            build_issue(
                "MISSING_DTG",
                "SWXA missing DTG: template field - A2-3",
                start=start,
                end=end,
                location="dtg",
            )
        )
    if not SWXC_LINE.search(body):
        issues.append(
            build_issue(
                "MISSING_SWXC",
                "SWXA missing SWXC: template field - A2-3",
                start=start,
                end=end,
                location="swxc",
            )
        )
    issues.extend(_check_swxa_spacewx_membership(body, start=start))
    # F28 theme SX1 - exceptional remarks / forecast / next-advisory cues (#740).
    rmk_m = RMK_LINE.search(body)
    if rmk_m:
        rmk_val = rmk_m.group(1).strip().rstrip("=").upper()
        if rmk_val == "NIL":
            issues.append(
                build_issue(
                    "SWXA_RMK_NIL",
                    "SWXA RMK NIL - remarks inapplicable",
                    start=rmk_m.start(1),
                    end=rmk_m.end(1),
                    location="remarks",
                )
            )
    no_swx = NO_SWX_EXP.search(body)
    if no_swx is not None:
        issues.append(
            build_issue(
                "SWXA_FCST_NO_SWX_EXP",
                "SWXA forecast NO SWX EXP - no space weather expected",
                start=no_swx.start(),
                end=no_swx.end(),
                location="forecast",
            )
        )
    nxt_m = NXT_ADVISORY_LINE.search(body)
    if nxt_m and "NO FURTHER" in nxt_m.group(1).upper():
        issues.append(
            build_issue(
                "SWXA_NO_FURTHER_ADVISORIES",
                "SWXA NXT ADVISORY NO FURTHER ADVISORIES - next time inapplicable",
                start=nxt_m.start(1),
                end=nxt_m.end(1),
                location="next_advisory",
            )
        )
    return issues
