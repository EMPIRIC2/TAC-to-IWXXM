"""Checklist for a volcanic ash advisory (VAA)."""

from __future__ import annotations

from tac_validate.models import Issue
from tac_validate.product_checks.issues import build_issue
from tac_validate.product_checks.patterns import (
    DTG_LINE,
    NO_VA_EXP,
    NXT_ADVISORY_LINE,
    RMK_LINE,
    VAAC_LINE,
    VOLCANO_LINE,
)
from tac_validate.product_checks.tokens import body_span


def check_vaa(tac: str) -> list[Issue]:
    r"""Run every VAA check on one advisory.

    Examples
    --------
    >>> [issue.code for issue in check_vaa('VA ADVISORY\nDTG: 20040925/1900Z\nVAAC: TOKYO\nVOLCANO: UNKNOWN\n')]
    ['VAA_VOLCANO_UNKNOWN']
    """
    start, end, body = body_span(tac)
    issues: list[Issue] = []
    if not DTG_LINE.search(body):
        issues.append(
            build_issue(
                "MISSING_DTG",
                "VAA missing DTG: template field - A2-1",
                start=start,
                end=end,
                location="dtg",
            )
        )
    if not VAAC_LINE.search(body):
        issues.append(
            build_issue(
                "MISSING_VAAC",
                "VAA missing VAAC: template field - A2-1",
                start=start,
                end=end,
                location="vaac",
            )
        )
    # F26 theme V1 - exceptional volcano / remarks / forecast / next-advisory cues (#736).
    volcano_m = VOLCANO_LINE.search(body)
    if not volcano_m:
        issues.append(
            build_issue(
                "MISSING_VOLCANO",
                "VAA missing VOLCANO: template field - A2-1",
                start=start,
                end=end,
                location="volcano",
            )
        )
    else:
        volcano_val = volcano_m.group(1).strip().upper()
        v_start, v_end = volcano_m.start(1), volcano_m.end(1)
        if not volcano_val:
            issues.append(
                build_issue(
                    "MISSING_VOLCANO",
                    "VAA missing VOLCANO: template field - A2-1",
                    start=volcano_m.start(),
                    end=volcano_m.end(),
                    location="volcano",
                )
            )
        elif volcano_val.split()[0] == "UNKNOWN":
            issues.append(
                build_issue(
                    "VAA_VOLCANO_UNKNOWN",
                    "VAA VOLCANO UNKNOWN - exceptional name allowed",
                    start=v_start,
                    end=v_end,
                    location="volcano",
                )
            )
        elif volcano_val.split()[0] == "UNNAMED":
            issues.append(
                build_issue(
                    "VAA_VOLCANO_UNNAMED",
                    "VAA VOLCANO UNNAMED - exceptional name allowed",
                    start=v_start,
                    end=v_end,
                    location="volcano",
                )
            )
    rmk_m = RMK_LINE.search(body)
    if rmk_m:
        rmk_val = rmk_m.group(1).strip().rstrip("=").upper()
        if rmk_val == "NIL":
            issues.append(
                build_issue(
                    "VAA_RMK_NIL",
                    "VAA RMK NIL - remarks inapplicable",
                    start=rmk_m.start(1),
                    end=rmk_m.end(1),
                    location="remarks",
                )
            )
    no_va = NO_VA_EXP.search(body)
    if no_va is not None:
        issues.append(
            build_issue(
                "VAA_FCST_NO_VA_EXP",
                "VAA forecast NO VA EXP - status NO_VOLCANIC_ASH_EXPECTED",
                start=no_va.start(),
                end=no_va.end(),
                location="forecast",
            )
        )
    nxt_m = NXT_ADVISORY_LINE.search(body)
    if nxt_m and "NO FURTHER" in nxt_m.group(1).upper():
        issues.append(
            build_issue(
                "VAA_NO_FURTHER_ADVISORIES",
                "VAA NXT ADVISORY NO FURTHER ADVISORIES - next time inapplicable",
                start=nxt_m.start(1),
                end=nxt_m.end(1),
                location="next_advisory",
            )
        )
    return issues
