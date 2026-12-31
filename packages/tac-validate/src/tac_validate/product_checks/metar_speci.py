"""Checklist for METAR and SPECI."""

from __future__ import annotations

import re

from tac_validate.detectors.catalog_load import detector_mode
from tac_validate.detectors.run import run_r2_visibility_detectors, run_theme_pack
from tac_validate.models import Issue
from tac_validate.product_checks.issues import build_issue
from tac_validate.product_checks.metar_speci_short_codes import check_metar_speci_short_codes
from tac_validate.product_checks.patterns import (
    AHL_HEADING_LINE,
    QNH_GROUP,
    QNH_NOT_OBS,
    TEMP,
    TEMP_DEWPOINT_NIL,
    VIS_BAD,
    VIS_OK,
    WIND,
)
from tac_validate.product_checks.report_count import check_multiple_reports
from tac_validate.product_checks.tokens import body_span
from tac_validate.product_checks.wmo782.checklist import check_wmo782_metar_speci_quality
from tac_validate.product_checks.wmo782.identity import check_wmo782_first_groups_and_modifiers
from tac_validate.theme_checks.cloud import r4_cloud
from tac_validate.theme_checks.identity_order import r1_identity_order
from tac_validate.theme_checks.modifiers import r8_modifiers, r8_nil_gate
from tac_validate.theme_checks.remarks import r5_remarks
from tac_validate.theme_checks.weather import r3_weather


def check_metar_speci(tac: str, product: str) -> list[Issue]:
    """Run every METAR or SPECI check on one report.

    Examples
    --------
    >>> [issue.code for issue in check_metar_speci('METAR KJFK 121255Z 18008KT 10SM SCT040 22/18=', 'METAR')]
    ['MISSING_QNH']
    """
    start, end, body = body_span(tac)
    upper = body.upper()
    # Drop trailing '=' for token scans.
    core = upper[:-1] if upper.endswith("=") else upper
    tokens = core.replace("=", " ").split()
    issues: list[Issue] = []
    issues.extend(check_multiple_reports(tac, product))

    mode = detector_mode()
    use_detectors = mode != "legacy"
    # R8 NIL: short-circuit body checklist when NIL is the report content.
    if "NIL" in tokens:
        if use_detectors:
            issues.extend(run_theme_pack("metar-speci-r8-modifiers", tac, product))
        else:
            nil_issues = r8_nil_gate(tac, product) or []
            issues.extend(nil_issues)
        # Still apply WMO-782 identification matrix (NIL/AUTO conflict, placement).
        issues.extend(
            check_wmo782_first_groups_and_modifiers(
                tokens,
                product=product,
                core=core,
                body_start=start,
                body_end=end,
            )
        )
        return issues

    if use_detectors:
        issues.extend(run_theme_pack("metar-speci-r1-identity-order", tac, product))
    else:
        issues.extend(r1_identity_order(tac, product))

    wind_tokens = [t for t in tokens if t == "CALM" or t.endswith(("KT", "MPS"))]
    has_good_wind = any(WIND.fullmatch(t) for t in wind_tokens)
    if not has_good_wind and not wind_tokens:
        issues.append(
            build_issue(
                "MISSING_WIND",
                f"{product} missing surface wind group - A3-2 #5",
                start=start,
                end=end,
                location="wind",
            )
        )

    # M2/M3: R2 via detector pack by default; legacy keeps inline path for compares.
    if use_detectors:
        issues.extend(run_r2_visibility_detectors(tac, product))
    else:
        rmk_at = core.find("RMK")
        vis_core = core[:rmk_at] if rmk_at >= 0 else core
        # Observation only — trend TEMPO/BECMG/NOSIG vis must not satisfy A3-2 #6 (T065).
        trend_cut = re.search(r"\b(?:TEMPO|BECMG|NOSIG)\b", vis_core)
        if trend_cut is not None:
            vis_core = vis_core[: trend_cut.start()]
        vis_core = "\n".join(line for line in vis_core.splitlines() if not AHL_HEADING_LINE.match(line.strip()))
        bad_vis = list(VIS_BAD.finditer(vis_core))
        if bad_vis:
            issues.extend(
                build_issue(
                    "INVALID_VISIBILITY",
                    f"{product} invalid visibility token {match.group(1)!r} - research R2",
                    start=start + match.start(1),
                    end=start + match.end(1),
                    location="visibility",
                )
                for match in bad_vis
            )
        elif not VIS_OK.search(vis_core):
            issues.append(
                build_issue(
                    "MISSING_VISIBILITY",
                    f"{product} missing visibility or CAVOK - A3-2 #6",
                    start=start,
                    end=end,
                    location="visibility",
                )
            )

    if use_detectors:
        issues.extend(run_theme_pack("metar-speci-r3-weather", tac, product))
    else:
        issues.extend(r3_weather(tac, product))

    dewpoint_nil = TEMP_DEWPOINT_NIL.search(core)
    if dewpoint_nil is not None:
        issues.append(
            build_issue(
                "DEWPOINT_NOT_OBSERVABLE",
                f"{product} dewpoint not observable (tt///) - temperature present",
                start=start + dewpoint_nil.start(),
                end=start + dewpoint_nil.end(),
                location="temperature",
            )
        )
    elif not TEMP.search(core):
        issues.append(
            build_issue(
                "MISSING_TEMP_DEWPOINT",
                f"{product} missing temperature/dewpoint tt/td - A3-2 #10",
                start=start,
                end=end,
                location="temperature",
            )
        )

    if not QNH_GROUP.search(core) and not QNH_NOT_OBS.search(core):
        issues.append(
            build_issue(
                "MISSING_QNH",
                f"{product} missing QNH/altimeter (Qnnnn/Annnn) - A3-2 #11",
                start=start,
                end=end,
                location="pressure",
            )
        )

    if use_detectors:
        issues.extend(run_theme_pack("metar-speci-r4-cloud", tac, product))
        issues.extend(run_theme_pack("metar-speci-r5-remarks", tac, product))
        issues.extend(run_theme_pack("metar-speci-r8-modifiers", tac, product))
    else:
        issues.extend(r4_cloud(tac, product))
        issues.extend(r5_remarks(tac, product))
        issues.extend(r8_modifiers(tac, product))

    issues.extend(
        check_metar_speci_short_codes(
            tokens,
            product=product,
            core=core,
            body_start=start,
            body_end=end,
        )
    )
    issues.extend(
        check_wmo782_metar_speci_quality(
            tokens,
            product=product,
            core=core,
            body_start=start,
            body_end=end,
        )
    )
    return issues
