"""Checklist for SIGMET and AIRMET: identity and valid period, then the checks of each kind."""

from __future__ import annotations

import re

from tac_validate.models import Issue
from tac_validate.product_checks.issues import build_issue
from tac_validate.product_checks.patterns import SIGMET_CNL, SIGMET_TC_TOKEN, SIGMET_VA_TOKEN, VALID_PERIOD
from tac_validate.product_checks.report_count import check_multiple_reports
from tac_validate.product_checks.sigmet_airmet.airmet_checks import (
    check_airmet_movement_and_status,
    check_airmet_sequence_and_fir,
)
from tac_validate.product_checks.sigmet_airmet.phenomenon_families import (
    AIRMET_FAMILIES,
    SIGMET_FAMILIES,
    count_families,
)
from tac_validate.product_checks.sigmet_airmet.sigmet_required_groups import check_sigmet_required_groups
from tac_validate.product_checks.sigmet_airmet.sigmet_special_forms import check_sigmet_special_forms
from tac_validate.product_checks.sigmet_airmet.tc_sigmet import check_tc_sigmet
from tac_validate.product_checks.sigmet_airmet.us_sigmet import (
    CONVECTIVE_SIGMET_BULLETIN,
    check_convective_sigmet,
    check_us_domestic_ws_sigmet,
    is_us_domestic_ws_sigmet,
)
from tac_validate.product_checks.sigmet_airmet.va_sigmet import check_va_sigmet
from tac_validate.product_checks.tokens import body_span

# Annex 3 minimum identity: CCCC immediately before SIGMET or AIRMET (#1564).
_SIGMET_AIRMET_CCCC_IDENTITY = re.compile(r"\b[A-Z]{4}\s+(?:SIGMET|AIRMET)\b")


def check_sigmet_airmet(tac: str, product: str) -> list[Issue]:
    """Run every check on one SIGMET or AIRMET.

    Examples
    --------
    >>> [issue.code for issue in check_sigmet_airmet('YUDD SIGMET 2 VALID 101200/101600 YUSO- YUDD FIR OBSC TS=', 'SIGMET')]
    ['SIGMET_SEQUENCE', 'FIR_OR_CTA', 'MISSING_OBS_OR_FCST']
    """
    start, end, body = body_span(tac)
    upper = body.upper()
    core = upper[:-1] if upper.endswith("=") else upper
    issues: list[Issue] = []
    # F23 theme C1 - one IWXXM report per TAC report (shared with METAR/SPECI/TAF).
    issues.extend(check_multiple_reports(tac, product))

    if product == "SIGMET" and CONVECTIVE_SIGMET_BULLETIN.search(upper):
        issues.extend(check_convective_sigmet(start=start, end=end, upper=upper))
        return issues

    if product == "SIGMET" and is_us_domestic_ws_sigmet(upper):
        issues.extend(check_us_domestic_ws_sigmet(start=start, end=end, upper=upper))
        return issues

    # Minimum Annex 3 skeleton: CCCC SIGMET|AIRMET … VALID YYGGgg/YYGGgg.
    # US convective / domestic WS return above (VALID UNTIL forms).
    if product in {"SIGMET", "AIRMET"} and not _SIGMET_AIRMET_CCCC_IDENTITY.search(upper):
        issues.append(
            build_issue(
                "MISSING_CCCC",
                f"{product} missing ICAO location (CCCC) before {product}",
                start=start,
                end=end,
                location="header",
            )
        )

    if not VALID_PERIOD.search(upper):
        issues.append(
            build_issue(
                "MISSING_VALID",
                f"{product} missing VALID ddhhmm/ddhhmm period - A6 identity",
                start=start,
                end=end,
                location="valid",
            )
        )

    if product == "SIGMET":
        issues.extend(check_sigmet_special_forms(start=start, end=end, upper=upper))
        # CNL reports intentionally omit phenomenon - skip multi-family + G2 body gates.
        if SIGMET_CNL.search(upper[:-1] if upper.endswith("=") else upper):
            return issues
        is_va = bool(SIGMET_VA_TOKEN.search(upper))
        is_tc = bool(SIGMET_TC_TOKEN.search(upper))
        issues.extend(check_sigmet_required_groups(start=start, end=end, upper=upper, is_va=is_va, is_tc=is_tc))
        if is_va:
            issues.extend(check_va_sigmet(start=start, end=end, upper=upper))
        if is_tc and not is_va:
            issues.extend(check_tc_sigmet(start=start, end=end, upper=upper))
    elif product == "AIRMET":
        # F24 theme A1 - sequence + FIR (CNL still needs identity; skip multi-family below).
        issues.extend(check_airmet_sequence_and_fir(start=start, end=end, upper=upper))
        if SIGMET_CNL.search(upper[:-1] if upper.endswith("=") else upper):
            return issues
        # F24 theme A2 - OBS/STNR/intensity/TOP ABV (phenomenon families below).
        issues.extend(check_airmet_movement_and_status(start=start, end=end, upper=upper))

    families = SIGMET_FAMILIES if product == "SIGMET" else AIRMET_FAMILIES
    hit = count_families(upper, families)
    if len(hit) > 1:
        issues.append(
            build_issue(
                "MULTIPLE_PHENOMENA",
                f"{product} encodes multiple phenomenon families {hit} - A6 one-phenomenon gate",
                start=start,
                end=end,
                location="phenomenon",
            )
        )

    tokens = core.replace("=", " ").replace("\n", " ").split()
    malformed: list[Issue] = []
    for tok in tokens:
        lat = re.fullmatch(r"[NS](?P<deg>\d{2})(?P<min>\d{2})", tok)
        bad_lat = bool(lat and (int(lat.group("deg")) > 90 or int(lat.group("min")) > 59))
        if tok.endswith("-?") or tok == "METAR" or re.fullmatch(r"AT\d{4}Z", tok) or bad_lat:
            malformed.append(
                build_issue(
                    "MALFORMED_SOURCE_TOKEN",
                    f"{product} looks like a source typo or garbled group {tok!r}",
                    start=start,
                    end=end,
                    location="body",
                )
            )
    issues.extend(malformed)

    return issues
