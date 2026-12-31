"""Build an issue for a report and mark the token it is about."""

from __future__ import annotations

from tac_validate.issue_registry import issue_from
from tac_validate.models import Issue
from tac_validate.product_checks.message_cleanup import strip_research_refs
from tac_validate.product_checks.tokens import token_span_in_core


def build_issue(
    code: str,
    message: str,
    *,
    start: int,
    end: int,
    location: str = "body",
) -> Issue:
    """Build an issue from the registry, with a message that is fit for operators.

    Examples
    --------
    >>> build_issue('MISSING_WIND', 'METAR missing wind - research R8', start=0, end=5).message
    'METAR missing wind'
    """
    return issue_from(
        code,
        message=strip_research_refs(message),
        location=location,
        start=start,
        end=end,
    )


def membership_issue(
    *,
    product: str,
    token: str,
    family: str,
    start: int,
    end: int,
    location: str,
) -> Issue:
    """Build the issue for a token that is not in its WMO register.

    Examples
    --------
    >>> membership_issue(product='METAR', token='REXX', family='recent_weather', start=0, end=4, location='weather').message
    "METAR token 'REXX' not in WMO register (recent_weather)"
    """
    return build_issue(
        "UNKNOWN_WMO_MEMBERSHIP",
        f"{product} token {token!r} not in WMO register ({family})",
        start=start,
        end=end,
        location=location,
    )


def add_token_issue(
    issues: list[Issue],
    *,
    code: str,
    message: str,
    core: str,
    body_start: int,
    body_end: int,
    token: str,
    location: str = "modifier",
) -> None:
    """Add an issue that marks the token, or the whole report when the token is not found.

    Examples
    --------
    >>> issues = []
    >>> add_token_issue(issues, code='AUTO_PRESENT', message='METAR AUTO', core='METAR AUTO', body_start=0, body_end=10, token='AUTO')
    >>> (issues[0].code, issues[0].start, issues[0].end)
    ('AUTO_PRESENT', 6, 10)
    """
    span = token_span_in_core(core, token, body_start)
    if span is None:
        start, end = body_start, body_end
    else:
        start, end = span
    issues.append(build_issue(code, message, start=start, end=end, location=location))


def dedupe(issues: list[Issue]) -> list[Issue]:
    """Keep the first of the issues that share a code, a start and a message.

    Examples
    --------
    >>> issue = build_issue('MISSING_WIND', 'no wind', start=0, end=5)
    >>> len(dedupe([issue, issue]))
    1
    """
    seen: set[tuple[str, int, str]] = set()
    out: list[Issue] = []
    for issue in issues:
        key = (issue.code, issue.start or 0, issue.message)
        if key in seen:
            continue
        seen.add(key)
        out.append(issue)
    return out
