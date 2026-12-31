"""Checklist for TAF: identity and validity, NIL and CNL, then the forecast groups."""

from __future__ import annotations

import re

from tac_validate.models import Issue
from tac_validate.product_checks.issues import add_token_issue, build_issue
from tac_validate.product_checks.patterns import OBS_TIME, TAF_SKIP, TAF_VALIDITY
from tac_validate.product_checks.report_count import check_multiple_reports
from tac_validate.product_checks.taf.change_groups import check_taf_change_groups
from tac_validate.product_checks.taf.forecast_elements import check_taf_forecast_elements
from tac_validate.product_checks.tokens import body_span, first_icao
from tac_validate.product_checks.wmo782.thunderstorm_cloud import check_ts_requires_cb
from tac_validate.taf_amd import amd_modifier_present
from tac_validate.time_tokens import find_taf_issue_time_hit, incomplete_issue_time_message


def check_taf(tac: str) -> list[Issue]:
    """Run every TAF check on one report.

    Examples
    --------
    >>> [issue.code for issue in check_taf('TAF KJFK 231730Z NIL=')]
    ['NIL_REPORT']
    """
    start, end, body = body_span(tac)
    upper = body.upper()
    core = upper[:-1] if upper.endswith("=") else upper
    tokens = core.replace("=", " ").split()
    issues: list[Issue] = []
    product = "TAF"
    issues.extend(check_multiple_reports(tac, product))

    if first_icao(tokens, TAF_SKIP) is None:
        issues.append(
            build_issue(
                "MISSING_CCCC",
                "TAF missing ICAO location (CCCC) - A5-1 #2",
                start=start,
                end=end,
                location="station",
            )
        )

    time_hit = find_taf_issue_time_hit(tokens, core=core, body_start=start)
    if time_hit is not None:
        issues.append(
            build_issue(
                "INCOMPLETE_ISSUE_TIME",
                incomplete_issue_time_message(time_hit.token, kind=time_hit.kind),
                start=time_hit.start,
                end=time_hit.end,
                location="time",
            )
        )
    elif not OBS_TIME.search(core):
        issues.append(
            build_issue(
                "MISSING_ISSUE_TIME",
                "TAF missing issue time ddhhmmZ - A5-1 #3",
                start=start,
                end=end,
                location="time",
            )
        )

    # T1 NIL: missing forecast ends the message (A5-1 #4) - skip validity body gates.
    if "NIL" in tokens:
        if amd_modifier_present(tokens):
            add_token_issue(
                issues,
                code="AMD_PRESENT",
                message=f"{product} AMD modifier present - research T1",
                core=core,
                body_start=start,
                body_end=end,
                token="AMD",
            )
        if "COR" in tokens:
            add_token_issue(
                issues,
                code="COR_PRESENT",
                message=f"{product} COR modifier present - research T1",
                core=core,
                body_start=start,
                body_end=end,
                token="COR",
            )
        trailing = tokens[tokens.index("NIL") + 1 :]
        if trailing:
            add_token_issue(
                issues,
                code="INVALID_NIL",
                message=f"{product} NIL must not include body groups - research T1",
                core=core,
                body_start=start,
                body_end=end,
                token="NIL",
            )
        else:
            add_token_issue(
                issues,
                code="NIL_REPORT",
                message=f"{product} NIL report - research T1",
                core=core,
                body_start=start,
                body_end=end,
                token="NIL",
            )
        return issues

    if not TAF_VALIDITY.search(core):
        issues.append(
            build_issue(
                "MISSING_VALIDITY",
                "TAF missing validity period ddhh/ddhh - A5-1 #5",
                start=start,
                end=end,
                location="validity",
            )
        )

    if amd_modifier_present(tokens):
        add_token_issue(
            issues,
            code="AMD_PRESENT",
            message=f"{product} AMD modifier present - research T1",
            core=core,
            body_start=start,
            body_end=end,
            token="AMD",
        )
    if "COR" in tokens:
        add_token_issue(
            issues,
            code="COR_PRESENT",
            message=f"{product} COR modifier present - research T1",
            core=core,
            body_start=start,
            body_end=end,
            token="COR",
        )

    if "CNL" in tokens:
        # CNL must terminate the forecast content (A5-1 #6 paraphrase).
        cnl_idx = tokens.index("CNL")
        trailing = [t for t in tokens[cnl_idx + 1 :] if t not in {"="}]
        if trailing:
            add_token_issue(
                issues,
                code="INVALID_CNL_SHAPE",
                message="TAF CNL must end the message - A5-1 #6",
                core=core,
                body_start=start,
                body_end=end,
                token="CNL",
            )
        else:
            add_token_issue(
                issues,
                code="CNL_REPORT",
                message=f"{product} CNL cancel report - research T1",
                core=core,
                body_start=start,
                body_end=end,
                token="CNL",
            )
        return issues

    # T2 change groups - FM / BECMG / TEMPO / PROB + TL / AT (App 5 §1.4 / A5-2).
    check_taf_change_groups(
        issues,
        tokens=tokens,
        product=product,
        core=core,
        body_start=start,
        body_end=end,
    )
    # F15/F20 — TS in a TAF segment requires CB accompaniment (WMO-No. 782 §26).
    issues.extend(
        check_ts_requires_cb(
            tokens,
            product=product,
            core=core,
            body_start=start,
            body_end=end,
            is_auto="AUTO" in tokens,
            split_taf_groups=True,
        )
    )
    # T3 - TX/TN base-only, with the stations of _TX_TN_AFTER_CHANGE_STATIONS as the exception.
    check_taf_forecast_elements(
        issues,
        tokens=tokens,
        product=product,
        core=core,
        body_start=start,
        body_end=end,
    )
    spaced_cavok = any(tokens[i : i + 5] == ["C", "A", "V", "O", "K"] for i in range(max(0, len(tokens) - 4)))
    issues.extend(
        build_issue(
            "MALFORMED_SOURCE_TOKEN",
            f"{product} looks like a source typo or garbled group {tok!r}",
            start=start,
            end=end,
            location="body",
        )
        for tok in tokens
        if tok in {"-VCTSRA", "SC045", "BKN0206", "ECMG"}
        or re.fullmatch(r"\d{4}/\d{5}", tok)
        or re.fullmatch(r"(?:FEW|SCT|BKN|OVC)\d{4,}", tok)
    )
    if spaced_cavok:
        issues.append(
            build_issue(
                "MALFORMED_SOURCE_TOKEN",
                f"{product} looks like a source typo or garbled group 'C A V O K'",
                start=start,
                end=end,
                location="body",
            )
        )

    return issues
