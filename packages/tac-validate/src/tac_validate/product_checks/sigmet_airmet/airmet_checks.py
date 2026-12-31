"""Checks for an AIRMET."""

from __future__ import annotations

from tac_validate.models import Issue
from tac_validate.product_checks.issues import add_token_issue
from tac_validate.product_checks.patterns import (
    AIRMET_NO_SEQ,
    AIRMET_SEQ,
    SIGMET_FIR_CTA,
    SIGMET_INTENSITY,
    SIGMET_MOV,
    SIGMET_MOV_DIR,
    SIGMET_MOV_STNR_ADJACENT,
    SIGMET_OBS_FCST,
    SIGMET_STNR,
    SIGMET_TOP_ABV_BLW,
)
from tac_validate.value_bounds.listed import has_typed_status


def check_airmet_sequence_and_fir(*, start: int, end: int, upper: str) -> list[Issue]:
    """Check the sequence number and the FIR.

    Examples
    --------
    >>> [issue.code for issue in check_airmet_sequence_and_fir(start=0, end=40, upper='YUDD AIRMET VALID 101200/101600 YUDD FIR')]
    ['MISSING_SEQUENCE', 'FIR_OR_CTA']
    """
    issues: list[Issue] = []
    core = upper[:-1] if upper.endswith("=") else upper

    seq = AIRMET_SEQ.search(core)
    if seq is not None:
        add_token_issue(
            issues,
            code="SIGMET_SEQUENCE",
            message="AIRMET sequence number present",
            core=core,
            body_start=start,
            body_end=end,
            token=seq.group(1),
        )
    elif AIRMET_NO_SEQ.search(core):
        add_token_issue(
            issues,
            code="MISSING_SEQUENCE",
            message="AIRMET missing sequence number after AIRMET",
            core=core,
            body_start=start,
            body_end=end,
            token="AIRMET",
        )

    fir = SIGMET_FIR_CTA.search(core)
    if fir is not None:
        add_token_issue(
            issues,
            code="FIR_OR_CTA",
            message="AIRMET FIR/CTA/UIR airspace identity",
            core=core,
            body_start=start,
            body_end=end,
            token=fir.group(0).split("/")[0],
        )
    else:
        add_token_issue(
            issues,
            code="MISSING_FIR_OR_CTA",
            message="AIRMET missing FIR/CTA/UIR airspace identity",
            core=core,
            body_start=start,
            body_end=end,
            token="AIRMET",
        )

    return issues


def check_airmet_movement_and_status(*, start: int, end: int, upper: str) -> list[Issue]:
    """Check STNR and OBS or FCST, and note TOP ABV and a change of intensity.

    Examples
    --------
    >>> [issue.code for issue in check_airmet_movement_and_status(start=0, end=19, upper='AIRMET 1 MOV E STNR')]
    ['INVALID_STNR_MOVEMENT', 'MISSING_OBS_OR_FCST']
    """
    issues: list[Issue] = []
    core = upper[:-1] if upper.endswith("=") else upper

    if SIGMET_STNR.search(core):
        if SIGMET_MOV_STNR_ADJACENT.search(core) and not SIGMET_MOV_DIR.search(core):
            add_token_issue(
                issues,
                code="STNR_MOVEMENT",
                message="AIRMET STNR stationary movement",
                core=core,
                body_start=start,
                body_end=end,
                token="STNR",
            )
        elif SIGMET_MOV.search(core):
            add_token_issue(
                issues,
                code="INVALID_STNR_MOVEMENT",
                message="AIRMET STNR conflicts with MOV",
                core=core,
                body_start=start,
                body_end=end,
                token="STNR",
            )
        else:
            add_token_issue(
                issues,
                code="STNR_MOVEMENT",
                message="AIRMET STNR stationary movement",
                core=core,
                body_start=start,
                body_end=end,
                token="STNR",
            )

    if SIGMET_TOP_ABV_BLW.search(core):
        add_token_issue(
            issues,
            code="TOP_ABV_OR_BLW",
            message="AIRMET has TOP ABV/BLW (info)",
            core=core,
            body_start=start,
            body_end=end,
            token="TOP",
        )

    obs = SIGMET_OBS_FCST.search(core)
    if obs is not None:
        add_token_issue(
            issues,
            code="OBS_OR_FCST",
            message="AIRMET has OBS or FCST (info)",
            core=core,
            body_start=start,
            body_end=end,
            token=obs.group(0),
        )
    elif not has_typed_status(core, "AIRMET"):
        add_token_issue(
            issues,
            code="MISSING_OBS_OR_FCST",
            message="AIRMET missing OBS or FCST",
            core=core,
            body_start=start,
            body_end=end,
            token="AIRMET",
        )

    intensity = SIGMET_INTENSITY.search(core)
    if intensity is not None:
        add_token_issue(
            issues,
            code="INTENSITY_CHANGE",
            message="AIRMET has intensity trend INTSF/WKN/NC (info)",
            core=core,
            body_start=start,
            body_end=end,
            token=intensity.group(0),
        )

    return issues
