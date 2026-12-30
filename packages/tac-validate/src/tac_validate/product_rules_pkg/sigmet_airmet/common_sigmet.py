"""Product rules - sigmet_airmet."""

# pyright: reportWildcardImportFromLibrary=false, reportUnusedFunction=false
# pyright: reportWildcardImportFromLibrary=false, reportConstantRedefinition=false, reportUnknownVariableType=false, reportUnknownParameterType=false, reportUnknownArgumentType=false, reportInvalidTypeForm=false, reportUnusedImport=false, reportPrivateUsage=false, reportGeneralTypeIssues=false

from __future__ import annotations

import re

from tac_validate.models import Issue
from tac_validate.product_rules_pkg._common import *
from tac_validate.value_bounds.listed import has_typed_status


def _count_families(text: str, families: tuple[tuple[str, re.Pattern[str]], ...]) -> list[str]:
    """
    Internal helper ``_count_families``.

    Parameters
    ----------
    text : object
        Argument ``text``.
    families : object
        Argument ``families``.

    Returns
    -------
    object
        Return value.
    """
    found: list[str] = []
    for name, pattern in families:
        if pattern.search(text):
            found.append(name)
    return found


def _check_sigmet_g1(*, start: int, end: int, upper: str) -> list[Issue]:
    """
    Internal helper ``_check_sigmet_g1``.

    Parameters
    ----------
    start : object
        Argument ``start``.
    end : object
        Argument ``end``.
    upper : object
        Argument ``upper``.

    Returns
    -------
    object
        Return value.
    """
    # ruff: noqa: F403, F405
    issues: list[Issue] = []
    core = upper[:-1] if upper.endswith("=") else upper

    if _SIGMET_COR.search(core):
        _emit_token_info(
            issues,
            code="INVALID_SIGMET_COR",
            message="SIGMET must not use COR (cancel + re-issue) - research G1",
            core=core,
            body_start=start,
            body_end=end,
            token="COR",
        )

    if _SIGMET_CNL.search(core):
        # Cancel reports omit phenomenon/analysis (Guidance AIRMET/SIGMET CNL).
        # Remarks after RMK (e.g. ``RMK: TC LORENZO MOV TO KZWY FIR``) are not
        # analysis body — ICAO / EUR Doc 014 allow free-text remarks on CNL.
        analysis_core = core
        remark = re.search(r"(?<![A-Z0-9])RMK(?![A-Z0-9])", core)
        if remark is not None:
            analysis_core = core[: remark.start()].rstrip()
        hit = _count_families(analysis_core, _SIGMET_FAMILIES)
        if hit:
            _emit_token_info(
                issues,
                code="INVALID_SIGMET_CNL",
                message=(
                    "SIGMET CNL must omit phenomenon/analysis body (RMK remarks are allowed) - research G1 / ICAO"
                ),
                core=core,
                body_start=start,
                body_end=end,
                token="CNL",
            )
        else:
            _emit_token_info(
                issues,
                code="SIGMET_CNL",
                message="SIGMET CNL cancel report (RMK allowed) - research G1 / ICAO",
                core=core,
                body_start=start,
                body_end=end,
                token="CNL",
            )
            if _SIGMET_CNL_FIR_MOVED.search(core):
                _emit_token_info(
                    issues,
                    code="VA_CNL_FIR_MOVED",
                    message="VA SIGMET CNL identifies FIR to which ash has moved - research V1",
                    core=core,
                    body_start=start,
                    body_end=end,
                    token="FIR",
                )
        return issues

    if _SIGMET_STNR.search(core):
        # Habana idiom MOV STNR (no direction) is stationary, not a conflict.
        if _SIGMET_MOV_STNR_ADJACENT.search(core) and not _SIGMET_MOV_DIR.search(core):
            _emit_token_info(
                issues,
                code="STNR_MOVEMENT",
                message="SIGMET STNR stationary movement - research G1",
                core=core,
                body_start=start,
                body_end=end,
                token="STNR",
            )
        elif _SIGMET_MOV.search(core):
            _emit_token_info(
                issues,
                code="INVALID_STNR_MOVEMENT",
                message="SIGMET STNR conflicts with MOV - research G1",
                core=core,
                body_start=start,
                body_end=end,
                token="STNR",
            )
        else:
            _emit_token_info(
                issues,
                code="STNR_MOVEMENT",
                message="SIGMET STNR stationary movement - research G1",
                core=core,
                body_start=start,
                body_end=end,
                token="STNR",
            )

    if _SIGMET_WI.search(core):
        _emit_token_info(
            issues,
            code="POLYGON_LOCATION",
            message="SIGMET polygon/line WI geometry - research G1",
            core=core,
            body_start=start,
            body_end=end,
            token="WI",
        )
    elif _SIGMET_POINT_COORD.search(core):
        m = _SIGMET_POINT_COORD.search(core)
        assert m is not None
        _emit_token_info(
            issues,
            code="POINT_LOCATION",
            message=("SIGMET single-point location (encode CircleByCenterPoint r=0) - research G1"),
            core=core,
            body_start=start,
            body_end=end,
            token=m.group(0).split()[0],
        )

    if _SIGMET_TOP_ABV_BLW.search(core):
        _emit_token_info(
            issues,
            code="TOP_ABV_OR_BLW",
            message="SIGMET has TOP ABV/BLW (info)",
            core=core,
            body_start=start,
            body_end=end,
            token="TOP",
        )
    elif not _SIGMET_LEVEL_RANGE.search(core) and _SIGMET_SINGLE_LEVEL.search(core):
        m = _SIGMET_SINGLE_LEVEL.search(core)
        assert m is not None
        _emit_token_info(
            issues,
            code="SINGLE_ALTITUDE",
            message="SIGMET single altitude (same lower/upper) - research G1",
            core=core,
            body_start=start,
            body_end=end,
            token=m.group(0),
        )

    return issues


def _sigmet_validity_hours(start: str, end: str) -> float | None:
    """
    Internal helper ``_sigmet_validity_hours``.

    Parameters
    ----------
    start : object
        Argument ``start``.
    end : object
        Argument ``end``.

    Returns
    -------
    object
        Return value.
    """
    if len(start) != 6 or len(end) != 6 or not start.isdigit() or not end.isdigit():
        return None
    sd, sh, sm = int(start[:2]), int(start[2:4]), int(start[4:6])
    ed, eh, em = int(end[:2]), int(end[2:4]), int(end[4:6])
    if not (1 <= sd <= 31 and 1 <= ed <= 31 and sh < 24 and eh < 24 and sm < 60 and em < 60):
        return None
    start_m = sd * 24 * 60 + sh * 60 + sm
    end_m = ed * 24 * 60 + eh * 60 + em
    if end_m < start_m:
        # Day/month wrap (e.g. 312200/010200) - add one 31-day month bucket.
        end_m += 31 * 24 * 60
    return (end_m - start_m) / 60.0


def _check_sigmet_g2(
    *,
    start: int,
    end: int,
    upper: str,
    is_va: bool = False,
    is_tc: bool = False,
) -> list[Issue]:
    """
    Internal helper ``_check_sigmet_g2``.

    Parameters
    ----------
    start : object
        Argument ``start``.
    end : object
        Argument ``end``.
    upper : object
        Argument ``upper``.
    is_va : object
        Argument ``is_va``.
    is_tc : object
        Argument ``is_tc``.

    Returns
    -------
    object
        Return value.
    """
    issues: list[Issue] = []
    core = upper[:-1] if upper.endswith("=") else upper

    seq = _SIGMET_SEQ.search(core)
    if seq is not None:
        _emit_token_info(
            issues,
            code="SIGMET_SEQUENCE",
            message="SIGMET sequence number present - research G2",
            core=core,
            body_start=start,
            body_end=end,
            token=seq.group(1),
        )
    elif _SIGMET_NO_SEQ.search(core):
        _emit_token_info(
            issues,
            code="MISSING_SEQUENCE",
            message="SIGMET missing sequence number after SIGMET - research G2",
            core=core,
            body_start=start,
            body_end=end,
            token="SIGMET",
        )

    valid = _SIGMET_VALID_PAIR.search(core)
    if valid is not None:
        hours = _sigmet_validity_hours(valid.group(1), valid.group(2))
        if is_va:
            max_hours = _WV_MAX_VALIDITY_HOURS
            label = "6 hours (WV)"
        elif is_tc:
            max_hours = _WC_MAX_VALIDITY_HOURS
            label = "6 hours (WC)"
        else:
            max_hours = _WS_MAX_VALIDITY_HOURS
            label = "4 hours (WS)"
        if hours is not None and hours > max_hours:
            _emit_token_info(
                issues,
                code="INVALID_VALIDITY_DURATION",
                message=f"SIGMET VALID period exceeds {label} - research G2",
                core=core,
                body_start=start,
                body_end=end,
                token="VALID",
            )

    fir = _SIGMET_FIR_CTA.search(core)
    if fir is not None:
        _emit_token_info(
            issues,
            code="FIR_OR_CTA",
            message="SIGMET FIR/CTA/UIR airspace identity - research G2",
            core=core,
            body_start=start,
            body_end=end,
            token=fir.group(0).split("/")[0],
        )
    else:
        _emit_token_info(
            issues,
            code="MISSING_FIR_OR_CTA",
            message="SIGMET missing FIR/CTA/UIR airspace identity - research G2",
            core=core,
            body_start=start,
            body_end=end,
            token="SIGMET",
        )

    obs = _SIGMET_OBS_FCST.search(core)
    if obs is not None:
        _emit_token_info(
            issues,
            code="OBS_OR_FCST",
            message="SIGMET has OBS or FCST (info)",
            core=core,
            body_start=start,
            body_end=end,
            token=obs.group(0),
        )
    elif not _SIGMET_NO_VA_EXP.search(core) and not has_typed_status(core, "SIGMET"):
        _emit_token_info(
            issues,
            code="MISSING_OBS_OR_FCST",
            message="SIGMET missing OBS or FCST - research G2",
            core=core,
            body_start=start,
            body_end=end,
            token="SIGMET",
        )

    intensity = _SIGMET_INTENSITY.search(core)
    if intensity is not None:
        _emit_token_info(
            issues,
            code="INTENSITY_CHANGE",
            message="SIGMET has intensity trend INTSF/WKN/NC (info)",
            core=core,
            body_start=start,
            body_end=end,
            token=intensity.group(0),
        )

    return issues


__all__ = [
    "Issue",
    "_check_sigmet_g1",
    "_check_sigmet_g2",
    "_count_families",
    "_sigmet_validity_hours",
]
