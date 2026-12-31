"""Groups every SIGMET needs: sequence, valid period, FIR and OBS or FCST."""

from __future__ import annotations

from tac_validate.models import Issue
from tac_validate.product_checks.issues import add_token_issue
from tac_validate.product_checks.patterns import (
    SIGMET_FIR_CTA,
    SIGMET_INTENSITY,
    SIGMET_NO_SEQ,
    SIGMET_NO_VA_EXP,
    SIGMET_OBS_FCST,
    SIGMET_SEQ,
    SIGMET_VALID_PAIR,
    WC_MAX_VALIDITY_HOURS,
    WS_MAX_VALIDITY_HOURS,
    WV_MAX_VALIDITY_HOURS,
)
from tac_validate.value_bounds.listed import has_typed_status


def _sigmet_validity_hours(start: str, end: str) -> float | None:
    """Return the hours between two ddhhmm times, or None when a time is not real."""
    if len(start) != 6 or len(end) != 6 or not start.isdigit() or not end.isdigit():
        return None
    sd, sh, sm = int(start[:2]), int(start[2:4]), int(start[4:6])
    ed, eh, em = int(end[:2]), int(end[2:4]), int(end[4:6])
    if not (1 <= sd <= 31 and 1 <= ed <= 31 and sh < 24 and eh < 24 and sm < 60 and em < 60):
        return None
    start_m = sd * 24 * 60 + sh * 60 + sm
    end_m = ed * 24 * 60 + eh * 60 + em
    if end_m < start_m:
        # Day/month wrap (e.g. 312200/010200) - add one 31-day month bucket.
        end_m += 31 * 24 * 60
    return (end_m - start_m) / 60.0


def check_sigmet_required_groups(
    *,
    start: int,
    end: int,
    upper: str,
    is_va: bool = False,
    is_tc: bool = False,
) -> list[Issue]:
    """Check the sequence, the length of the valid period, the FIR and OBS or FCST.

    Examples
    --------
    >>> [issue.code for issue in check_sigmet_required_groups(start=0, end=44, upper='YUDD SIGMET VALID 101200/101600 YUDD FIR OBS')]
    ['MISSING_SEQUENCE', 'FIR_OR_CTA', 'OBS_OR_FCST']
    """
    issues: list[Issue] = []
    core = upper[:-1] if upper.endswith("=") else upper

    seq = SIGMET_SEQ.search(core)
    if seq is not None:
        add_token_issue(
            issues,
            code="SIGMET_SEQUENCE",
            message="SIGMET sequence number present - research G2",
            core=core,
            body_start=start,
            body_end=end,
            token=seq.group(1),
        )
    elif SIGMET_NO_SEQ.search(core):
        add_token_issue(
            issues,
            code="MISSING_SEQUENCE",
            message="SIGMET missing sequence number after SIGMET - research G2",
            core=core,
            body_start=start,
            body_end=end,
            token="SIGMET",
        )

    valid = SIGMET_VALID_PAIR.search(core)
    if valid is not None:
        hours = _sigmet_validity_hours(valid.group(1), valid.group(2))
        if is_va:
            max_hours = WV_MAX_VALIDITY_HOURS
            label = "6 hours (WV)"
        elif is_tc:
            max_hours = WC_MAX_VALIDITY_HOURS
            label = "6 hours (WC)"
        else:
            max_hours = WS_MAX_VALIDITY_HOURS
            label = "4 hours (WS)"
        if hours is not None and hours > max_hours:
            add_token_issue(
                issues,
                code="INVALID_VALIDITY_DURATION",
                message=f"SIGMET VALID period exceeds {label} - research G2",
                core=core,
                body_start=start,
                body_end=end,
                token="VALID",
            )

    fir = SIGMET_FIR_CTA.search(core)
    if fir is not None:
        add_token_issue(
            issues,
            code="FIR_OR_CTA",
            message="SIGMET FIR/CTA/UIR airspace identity - research G2",
            core=core,
            body_start=start,
            body_end=end,
            token=fir.group(0).split("/")[0],
        )
    else:
        add_token_issue(
            issues,
            code="MISSING_FIR_OR_CTA",
            message="SIGMET missing FIR/CTA/UIR airspace identity - research G2",
            core=core,
            body_start=start,
            body_end=end,
            token="SIGMET",
        )

    obs = SIGMET_OBS_FCST.search(core)
    if obs is not None:
        add_token_issue(
            issues,
            code="OBS_OR_FCST",
            message="SIGMET has OBS or FCST (info)",
            core=core,
            body_start=start,
            body_end=end,
            token=obs.group(0),
        )
    elif not SIGMET_NO_VA_EXP.search(core) and not has_typed_status(core, "SIGMET"):
        add_token_issue(
            issues,
            code="MISSING_OBS_OR_FCST",
            message="SIGMET missing OBS or FCST - research G2",
            core=core,
            body_start=start,
            body_end=end,
            token="SIGMET",
        )

    intensity = SIGMET_INTENSITY.search(core)
    if intensity is not None:
        add_token_issue(
            issues,
            code="INTENSITY_CHANGE",
            message="SIGMET has intensity trend INTSF/WKN/NC (info)",
            core=core,
            body_start=start,
            body_end=end,
            token=intensity.group(0),
        )

    return issues
