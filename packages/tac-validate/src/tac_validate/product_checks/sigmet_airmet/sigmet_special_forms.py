"""SIGMET forms that need care: COR, CNL, STNR, geometry and flight levels."""

from __future__ import annotations

import re

from tac_validate.models import Issue
from tac_validate.product_checks.issues import add_token_issue
from tac_validate.product_checks.patterns import (
    SIGMET_CNL,
    SIGMET_CNL_FIR_MOVED,
    SIGMET_COR,
    SIGMET_LEVEL_RANGE,
    SIGMET_MOV,
    SIGMET_MOV_DIR,
    SIGMET_MOV_STNR_ADJACENT,
    SIGMET_POINT_COORD,
    SIGMET_SINGLE_LEVEL,
    SIGMET_STNR,
    SIGMET_TOP_ABV_BLW,
    SIGMET_WI,
)
from tac_validate.product_checks.sigmet_airmet.phenomenon_families import SIGMET_FAMILIES, count_families


def check_sigmet_special_forms(*, start: int, end: int, upper: str) -> list[Issue]:
    """Check COR, CNL and STNR, and note the kind of geometry and flight level.

    Examples
    --------
    >>> [issue.code for issue in check_sigmet_special_forms(start=0, end=22, upper='YUDD SIGMET 2 COR STNR')]
    ['INVALID_SIGMET_COR', 'STNR_MOVEMENT']
    """
    issues: list[Issue] = []
    core = upper[:-1] if upper.endswith("=") else upper

    if SIGMET_COR.search(core):
        add_token_issue(
            issues,
            code="INVALID_SIGMET_COR",
            message="SIGMET must not use COR (cancel + re-issue) - research G1",
            core=core,
            body_start=start,
            body_end=end,
            token="COR",
        )

    if SIGMET_CNL.search(core):
        # Cancel reports omit phenomenon/analysis (Guidance AIRMET/SIGMET CNL).
        # Remarks after RMK (e.g. ``RMK: TC LORENZO MOV TO KZWY FIR``) are not
        # analysis body — ICAO / EUR Doc 014 allow free-text remarks on CNL.
        analysis_core = core
        remark = re.search(r"(?<![A-Z0-9])RMK(?![A-Z0-9])", core)
        if remark is not None:
            analysis_core = core[: remark.start()].rstrip()
        hit = count_families(analysis_core, SIGMET_FAMILIES)
        if hit:
            add_token_issue(
                issues,
                code="INVALID_SIGMET_CNL",
                message=(
                    "SIGMET CNL must omit phenomenon/analysis body (RMK remarks are allowed) - research G1 / ICAO"
                ),
                core=core,
                body_start=start,
                body_end=end,
                token="CNL",
            )
        else:
            add_token_issue(
                issues,
                code="SIGMET_CNL",
                message="SIGMET CNL cancel report (RMK allowed) - research G1 / ICAO",
                core=core,
                body_start=start,
                body_end=end,
                token="CNL",
            )
            if SIGMET_CNL_FIR_MOVED.search(core):
                add_token_issue(
                    issues,
                    code="VA_CNL_FIR_MOVED",
                    message="VA SIGMET CNL identifies FIR to which ash has moved - research V1",
                    core=core,
                    body_start=start,
                    body_end=end,
                    token="FIR",
                )
        return issues

    if SIGMET_STNR.search(core):
        # Habana idiom MOV STNR (no direction) is stationary, not a conflict.
        if SIGMET_MOV_STNR_ADJACENT.search(core) and not SIGMET_MOV_DIR.search(core):
            add_token_issue(
                issues,
                code="STNR_MOVEMENT",
                message="SIGMET STNR stationary movement - research G1",
                core=core,
                body_start=start,
                body_end=end,
                token="STNR",
            )
        elif SIGMET_MOV.search(core):
            add_token_issue(
                issues,
                code="INVALID_STNR_MOVEMENT",
                message="SIGMET STNR conflicts with MOV - research G1",
                core=core,
                body_start=start,
                body_end=end,
                token="STNR",
            )
        else:
            add_token_issue(
                issues,
                code="STNR_MOVEMENT",
                message="SIGMET STNR stationary movement - research G1",
                core=core,
                body_start=start,
                body_end=end,
                token="STNR",
            )

    if SIGMET_WI.search(core):
        add_token_issue(
            issues,
            code="POLYGON_LOCATION",
            message="SIGMET polygon/line WI geometry - research G1",
            core=core,
            body_start=start,
            body_end=end,
            token="WI",
        )
    elif SIGMET_POINT_COORD.search(core):
        m = SIGMET_POINT_COORD.search(core)
        assert m is not None
        add_token_issue(
            issues,
            code="POINT_LOCATION",
            message=("SIGMET single-point location (encode CircleByCenterPoint r=0) - research G1"),
            core=core,
            body_start=start,
            body_end=end,
            token=m.group(0).split()[0],
        )

    if SIGMET_TOP_ABV_BLW.search(core):
        add_token_issue(
            issues,
            code="TOP_ABV_OR_BLW",
            message="SIGMET has TOP ABV/BLW (info)",
            core=core,
            body_start=start,
            body_end=end,
            token="TOP",
        )
    elif not SIGMET_LEVEL_RANGE.search(core) and SIGMET_SINGLE_LEVEL.search(core):
        m = SIGMET_SINGLE_LEVEL.search(core)
        assert m is not None
        add_token_issue(
            issues,
            code="SINGLE_ALTITUDE",
            message="SIGMET single altitude (same lower/upper) - research G1",
            core=core,
            body_start=start,
            body_end=end,
            token=m.group(0),
        )

    return issues
