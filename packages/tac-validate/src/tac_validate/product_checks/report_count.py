"""Tell when one bulletin holds more than one report."""

from __future__ import annotations

from tac_validate.models import Issue
from tac_validate.product_checks.issues import build_issue
from tac_validate.product_checks.tokens import body_span


def _report_segment_count(body: str) -> int:
    """Count the reports that ``=`` closes or separates."""
    return sum(1 for part in body.split("=") if part.strip())


def check_multiple_reports(tac: str, product: str) -> list[Issue]:
    """Return an issue when the bulletin holds two or more reports.

    Examples
    --------
    >>> [issue.code for issue in check_multiple_reports('METAR KJFK= METAR KLGA=', 'METAR')]
    ['MULTI_REPORT_BULLETIN']
    """
    start, end, body = body_span(tac)
    if _report_segment_count(body) < 2:
        return []
    return [
        build_issue(
            "MULTI_REPORT_BULLETIN",
            f"{product} bulletin has multiple TAC reports - one IWXXM report per TAC (Guidance C1)",
            start=start,
            end=end,
            location="bulletin",
        )
    ]
