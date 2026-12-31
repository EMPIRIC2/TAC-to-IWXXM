"""Checks for a volcanic ash SIGMET."""

from __future__ import annotations

from tac_validate.models import Issue
from tac_validate.product_checks.issues import add_token_issue
from tac_validate.product_checks.patterns import (
    SIGMET_CNL,
    SIGMET_NO_VA_EXP,
    SIGMET_POINT_COORD,
    SIGMET_VA_CLD,
    SIGMET_VA_TOKEN,
    SIGMET_VA_VOLCANO,
    SIGMET_WI,
)


def check_va_sigmet(*, start: int, end: int, upper: str) -> list[Issue]:
    """Check the volcano, the ash cloud and NO VA EXP.

    Examples
    --------
    >>> [issue.code for issue in check_va_sigmet(start=0, end=15, upper='SIGMET 2 VA CLD')]
    ['MISSING_VA_VOLCANO']
    """
    issues: list[Issue] = []
    core = upper[:-1] if upper.endswith("=") else upper

    if SIGMET_NO_VA_EXP.search(core):
        if SIGMET_VA_CLD.search(core):
            add_token_issue(
                issues,
                code="INVALID_NO_VA_EXP",
                message="VA SIGMET NO VA EXP must not include VA CLD body - research V1",
                core=core,
                body_start=start,
                body_end=end,
                token="NO",
            )
        else:
            add_token_issue(
                issues,
                code="NO_VA_EXP",
                message="VA SIGMET NO VA EXP absence token - research V1",
                core=core,
                body_start=start,
                body_end=end,
                token="NO",
            )

    if not SIGMET_VA_TOKEN.search(core):
        return issues

    # Volcano identity required for active VA (including NO VA EXP with volcano named).
    # Accept MT…PSN or VA [ERUPTION] [MT] NAME PSN (operational MHTG omits MT).
    if SIGMET_VA_VOLCANO.search(core):
        add_token_issue(
            issues,
            code="VA_VOLCANO_IDENTITY",
            message="VA SIGMET erupting volcano identity (name/MT PSN) - research V1",
            core=core,
            body_start=start,
            body_end=end,
            token="PSN",
        )
    elif not SIGMET_CNL.search(core):
        add_token_issue(
            issues,
            code="MISSING_VA_VOLCANO",
            message="VA SIGMET missing volcano identity (name/MT … PSN) - research V1",
            core=core,
            body_start=start,
            body_end=end,
            token="VA",
        )

    if SIGMET_VA_CLD.search(core) and (SIGMET_WI.search(core) or SIGMET_POINT_COORD.search(core)):
        add_token_issue(
            issues,
            code="VA_ASH_GEOMETRY",
            message="VA SIGMET ash cloud geometry / forecast position - research V1",
            core=core,
            body_start=start,
            body_end=end,
            token="VA",
        )

    return issues
