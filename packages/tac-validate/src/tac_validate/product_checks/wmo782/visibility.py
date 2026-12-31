"""Visibility steps, directional minimum and unobserved visibility (WMO-No. 782)."""

from __future__ import annotations

import re

from tac_validate.models import Issue
from tac_validate.product_checks.issues import build_issue
from tac_validate.product_checks.patterns import RVR, VIS_METERS, VIS_SOLIDUS, WIND
from tac_validate.product_checks.tokens import token_span_in_core

_DV_VIS = re.compile(r"^(\d{4})(N|NE|E|SE|S|SW|W|NW)$")


def _vis_meters_on_reporting_scale(value: int) -> bool:
    """Return whether a visibility in metres is one of the steps of WMO-No. 782."""
    if value >= 9999:
        return value == 9999
    if value < 800:
        return value % 50 == 0
    if value < 5000:
        return value % 100 == 0
    if value < 10000:
        return value % 1000 == 0
    return False  # pragma: no cover — gated by value >= 9999 above


def check_wmo782_visibility_quality(
    obs_tokens: list[str],
    *,
    product: str,
    core: str,
    body_start: int,
    body_end: int,
    is_auto: bool,
) -> list[Issue]:
    """Check unobserved visibility, the reporting steps and the directional minimum.

    Examples
    --------
    >>> report = '1234 1400SW'
    >>> [issue.code for issue in check_wmo782_visibility_quality(report.split(), product="METAR", core=report, body_start=0, body_end=11, is_auto=False)]
    ['VISIBILITY_SCALE_STEP']
    """
    issues: list[Issue] = []
    if "CAVOK" in obs_tokens:
        return issues

    for tok in obs_tokens:
        if is_auto and VIS_SOLIDUS.fullmatch(tok):
            span = token_span_in_core(core, tok, body_start)
            start, end = (body_start, body_end) if span is None else span
            issues.append(
                build_issue(
                    "AUTO_VISIBILITY_NOT_OBSERVABLE",
                    f"{product} AUTO report encodes visibility as {tok}",
                    start=start,
                    end=end,
                    location="visibility",
                )
            )
        if VIS_METERS.fullmatch(tok):
            value = int(tok)
            if not _vis_meters_on_reporting_scale(value):
                span = token_span_in_core(core, tok, body_start)
                start, end = (body_start, body_end) if span is None else span
                issues.append(
                    build_issue(
                        "VISIBILITY_SCALE_STEP",
                        f"{product} visibility value {tok!r} does not follow the reporting scale",
                        start=start,
                        end=end,
                        location="visibility",
                    )
                )
        dv = _DV_VIS.fullmatch(tok)
        if dv is not None:
            dval = int(dv.group(1))
            if not _vis_meters_on_reporting_scale(dval) and dval != 9999:
                span = token_span_in_core(core, tok, body_start)
                start, end = (body_start, body_end) if span is None else span
                issues.append(
                    build_issue(
                        "DIRECTIONAL_VISIBILITY_FORMAT",
                        f"{product} directional minimum visibility {tok!r} should use the "
                        "reporting scale with four digits plus a direction",
                        start=start,
                        end=end,
                        location="visibility",
                    )
                )
        # Almost-Dv tokens: wrong shape (for example 1000NN, 100SW).
        if (
            re.fullmatch(r"\d{3,5}[A-Z]{1,3}", tok)
            and not _DV_VIS.fullmatch(tok)
            and not tok.endswith(("KT", "MPS", "SM"))
            and not RVR.match(tok)
            and not WIND.fullmatch(tok)
        ):
            span = token_span_in_core(core, tok, body_start)
            start, end = (body_start, body_end) if span is None else span
            issues.append(
                build_issue(
                    "DIRECTIONAL_VISIBILITY_FORMAT",
                    f"{product} directional minimum visibility {tok!r} should be four "
                    "digits plus a direction (for example 1400SW)",
                    start=start,
                    end=end,
                    location="visibility",
                )
            )
    return issues
