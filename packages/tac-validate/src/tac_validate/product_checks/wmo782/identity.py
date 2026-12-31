"""First groups of a METAR or SPECI, and the place of COR, NIL and AUTO (WMO-No. 782)."""

from __future__ import annotations

from tac_validate.models import Issue
from tac_validate.product_checks.issues import build_issue
from tac_validate.product_checks.patterns import METAR_SPECI_SKIP, OBS_TIME, VIS_METERS, VIS_OK, WIND
from tac_validate.product_checks.tokens import first_icao_index, token_index, token_span_in_core


def check_wmo782_first_groups_and_modifiers(
    tokens: list[str],
    *,
    product: str,
    core: str,
    body_start: int,
    body_end: int,
) -> list[Issue]:
    """Check the first groups and the place of COR, NIL and AUTO.

    Examples
    --------
    >>> report = 'METAR KJFK 121255Z NIL AUTO'
    >>> [issue.code for issue in check_wmo782_first_groups_and_modifiers(report.split(), product="METAR", core=report, body_start=0, body_end=27)]
    ['NIL_AUTO_CONFLICT']
    """
    issues: list[Issue] = []
    if not tokens:
        return issues

    # Strip optional leading product keyword for index math.
    idx0 = 0
    if tokens[0] in {"METAR", "SPECI"}:
        idx0 = 1
    head = tokens[idx0:]
    if not head:
        issues.append(
            build_issue(
                "FIRST_GROUPS_FORMAT",
                f"{product} identification groups are incomplete",
                start=body_start,
                end=body_end,
                location="identity",
            )
        )
        return issues

    has_nil = "NIL" in tokens
    has_auto = "AUTO" in tokens
    has_cor = "COR" in tokens

    if has_nil and has_auto:
        span = token_span_in_core(core, "NIL", body_start) or token_span_in_core(core, "AUTO", body_start)
        start, end = (body_start, body_end) if span is None else span
        issues.append(
            build_issue(
                "NIL_AUTO_CONFLICT",
                f"{product} includes both NIL and AUTO",
                start=start,
                end=end,
                location="identity",
            )
        )

    # COR: WMO slot is after the code name; US practice also places COR after YYGGggZ.
    if has_cor:
        cor_i = tokens.index("COR")
        time_i = token_index(tokens, OBS_TIME)
        after_code = cor_i == (1 if tokens[0] in {"METAR", "SPECI"} else 0)
        after_time = time_i is not None and cor_i == time_i + 1
        if not (after_code or after_time):
            span = token_span_in_core(core, "COR", body_start)
            start, end = (body_start, body_end) if span is None else span
            issues.append(
                build_issue(
                    "COR_MISPLACED",
                    f"{product} places COR outside the accepted slot after the code name or after the date/time group",
                    start=start,
                    end=end,
                    location="identity",
                )
            )

    # AUTO must follow YYGGggZ (or appear after COR/CCCC/time in accepted shapes).
    if has_auto and not has_nil:
        auto_i = tokens.index("AUTO")
        time_i = token_index(tokens, OBS_TIME)
        if time_i is None or auto_i != time_i + 1:
            # Also accept AUTO immediately after product+COR+CCCC+time only.
            span = token_span_in_core(core, "AUTO", body_start)
            start, end = (body_start, body_end) if span is None else span
            issues.append(
                build_issue(
                    "AUTO_MISPLACED",
                    f"{product} places AUTO outside the accepted slot after the date/time group",
                    start=start,
                    end=end,
                    location="identity",
                )
            )

    # NIL must stand alone after identification (no wind/vis/body); placement after time.
    if has_nil:
        nil_i = tokens.index("NIL")
        time_i = token_index(tokens, OBS_TIME)
        cccc_i = first_icao_index(tokens, METAR_SPECI_SKIP)
        body_after = [t for t in tokens[nil_i + 1 :] if t not in {"=", ""} and not t.startswith("RMK")]
        misplaced = False
        if time_i is not None and nil_i != time_i + 1:
            # NIL comes right after the time. A report without a time has its own issue.
            misplaced = True
        if body_after and any(
            WIND.fullmatch(t) or VIS_OK.fullmatch(t) or VIS_METERS.fullmatch(t) or t == "CAVOK" for t in body_after
        ):
            misplaced = True
        if misplaced:
            span = token_span_in_core(core, "NIL", body_start)
            start, end = (body_start, body_end) if span is None else span
            issues.append(
                build_issue(
                    "NIL_MISPLACED",
                    f"{product} places NIL outside the accepted identification slot",
                    start=start,
                    end=end,
                    location="identity",
                )
            )

    # First-groups shape: need CCCC and YYGGggZ in order after optional COR.
    cccc_i = first_icao_index(tokens, METAR_SPECI_SKIP)
    time_i = token_index(tokens, OBS_TIME)
    shape_bad = cccc_i is None or time_i is None or cccc_i > time_i
    if not shape_bad and tokens[0] not in {"METAR", "SPECI"}:
        shape_bad = True
    # CCCC should be 4-char ICAO-like; reject obvious non-alpha station tokens already filtered.
    if not shape_bad and cccc_i is not None:
        # After product and optional COR, CCCC should be next identity group.
        expect_i = 1
        if len(tokens) > 1 and tokens[1] == "COR":
            expect_i = 2
        if cccc_i != expect_i:
            shape_bad = True
    if shape_bad:
        issues.append(
            build_issue(
                "FIRST_GROUPS_FORMAT",
                f"{product} identification groups do not match an accepted METAR/SPECI "
                "± COR/AUTO/NIL and CCCC YYGGggZ shape",
                start=body_start,
                end=body_end,
                location="identity",
            )
        )
    return issues
