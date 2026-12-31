"""Checks for a tropical cyclone SIGMET."""

from __future__ import annotations

from tac_validate.models import Issue
from tac_validate.product_checks.issues import add_token_issue
from tac_validate.product_checks.patterns import (
    SIGMET_OF_TC_CENTRE,
    SIGMET_TC_IDENTITY,
    SIGMET_TC_NAME,
    SIGMET_TC_TOKEN,
    SIGMET_WI,
)


def check_tc_sigmet(*, start: int, end: int, upper: str) -> list[Issue]:
    """Check the name of the cyclone and the area around its centre.

    Examples
    --------
    >>> [issue.code for issue in check_tc_sigmet(start=0, end=35, upper='SIGMET 2 TC GLORIA PSN N2706 W07306')]
    ['TC_CYCLONE_IDENTITY']
    """
    issues: list[Issue] = []
    core = upper[:-1] if upper.endswith("=") else upper

    has_identity = SIGMET_TC_IDENTITY.search(core) is not None
    has_of_centre = SIGMET_OF_TC_CENTRE.search(core) is not None
    has_tc_name = SIGMET_TC_NAME.search(core) is not None
    # TC family cue: named TC, OF TC CENTRE, or bare TC token (shared with G2 is_tc).
    if not (has_identity or has_of_centre or has_tc_name or SIGMET_TC_TOKEN.search(core)):
        return issues

    if has_identity:
        add_token_issue(
            issues,
            code="TC_CYCLONE_IDENTITY",
            message="TC SIGMET tropical cyclone identity (TC … PSN)",
            core=core,
            body_start=start,
            body_end=end,
            token="TC",
        )
    elif has_of_centre or has_tc_name:
        add_token_issue(
            issues,
            code="MISSING_TC_IDENTITY",
            message="TC SIGMET missing cyclone identity (TC … PSN)",
            core=core,
            body_start=start,
            body_end=end,
            token="TC",
        )

    if has_of_centre and SIGMET_WI.search(core):
        add_token_issue(
            issues,
            code="TC_CB_GEOMETRY",
            message="TC SIGMET CB geometry WI … OF TC CENTRE",
            core=core,
            body_start=start,
            body_end=end,
            token="TC",
        )

    return issues
