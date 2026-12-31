"""Checklist for a volcano observatory notice (VONA)."""

from __future__ import annotations

from tac_validate.models import Issue
from tac_validate.product_checks.issues import build_issue
from tac_validate.product_checks.patterns import DTG_LINE, DUR_LINE, ONSET_LINE, SVO_LINE, VOLCANO_LINE
from tac_validate.product_checks.tokens import body_span


def check_vona(tac: str) -> list[Issue]:
    r"""Run every VONA check on one notice.

    Examples
    --------
    >>> [issue.code for issue in check_vona('VONA\nDTG: 20201108/0100Z\nVOLCANO: MOUNT TEST\n')]
    ['MISSING_SVO']
    """
    start, end, body = body_span(tac)
    issues: list[Issue] = []
    if not DTG_LINE.search(body):
        issues.append(
            build_issue(
                "MISSING_DTG",
                "VONA missing DTG: template field - A7-1",
                start=start,
                end=end,
                location="dtg",
            )
        )
    if not SVO_LINE.search(body):
        issues.append(
            build_issue(
                "MISSING_SVO",
                "VONA missing SVO: template field - A7-1",
                start=start,
                end=end,
                location="svo",
            )
        )
    volcano_m = VOLCANO_LINE.search(body)
    if not volcano_m:
        issues.append(
            build_issue(
                "MISSING_VONA_VOLCANO",
                "VONA missing VOLCANO: template field - A7-1",
                start=start,
                end=end,
                location="volcano",
            )
        )
    onset_m = ONSET_LINE.search(body)
    if onset_m and onset_m.group(1).strip().rstrip("=").upper() == "NIL":
        issues.append(
            build_issue(
                "VONA_ONSET_NIL",
                "VONA ONSET NIL - onsetTime omitted",
                start=onset_m.start(1),
                end=onset_m.end(1),
                location="onset",
            )
        )
    dur_m = DUR_LINE.search(body)
    if dur_m and dur_m.group(1).strip().rstrip("=").upper() == "NIL":
        issues.append(
            build_issue(
                "VONA_DUR_NIL",
                "VONA DUR NIL - duration omitted",
                start=dur_m.start(1),
                end=dur_m.end(1),
                location="duration",
            )
        )
    return issues
