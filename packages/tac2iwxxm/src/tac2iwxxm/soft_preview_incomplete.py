"""Soft-preview notes for incomplete TAC tokens (time / visibility / cloud).

Library soft-preview must not silently drop incomplete groups. Catalogued codes
match ``tac-validate`` / ISSUE_CATALOG so API and UI show the same ids.

[Corpus: product §F7] [Corpus: product §F10] [Corpus: product §F15] [Corpus: domain]
"""

from __future__ import annotations

from typing import Any

from tac2iwxxm.models.convert_result import ConvertIssue

# Pre-convert incomplete-token codes operators must see before hard convert.
INCOMPLETE_TOKEN_CODES: frozenset[str] = frozenset(
    {
        "MISSING_OBS_TIME",
        "MISSING_VISIBILITY",
        "MISSING_TEMP_DEWPOINT",
        "MISSING_WIND",
        "MISSING_QNH",
        "MISSING_MANDATORY_DIGIT_AS_SOLIDUS",
        "VISIBILITY_MISSING_AS_SOLIDUS",
        "CLOUD_TYPE_NOT_OBSERVABLE",
    }
)

# Error-severity codes force soft-preview ok=False (not green Valid).
INCOMPLETE_TOKEN_SOFT_FAIL_CODES: frozenset[str] = frozenset(
    {
        "MISSING_OBS_TIME",
        "MISSING_VISIBILITY",
        "MISSING_TEMP_DEWPOINT",
        "MISSING_WIND",
        "MISSING_QNH",
    }
)


def incomplete_issues_from_ir(
    ir: dict[str, Any],
    *,
    tac: str,
    product: str,
) -> list[ConvertIssue]:
    """
    Build convert issues for incomplete visibility / cloud tokens on soft-preview.

    Parameters
    ----------
    ir
        METAR/SPECI intermediate representation.
    tac
        Source TAC (for optional span hints).
    product
        Product id (METAR / SPECI).

    Returns
    -------
    list[ConvertIssue]
        Catalogued notes; empty when no incomplete flags are set.
    """
    _ = tac  # reserved for span mapping in a later deepen
    product_u = (product or "METAR").upper()
    out: list[ConvertIssue] = []
    if ir.get("visibility_missing"):
        out.append(
            ConvertIssue(
                severity="error",
                code="MISSING_VISIBILITY",
                message=f"This {product_u} is missing visibility or CAVOK. Add a visibility group or CAVOK.",
                location="visibility",
            )
        )
    if ir.get("wind_missing"):
        out.append(
            ConvertIssue(
                severity="error",
                code="MISSING_WIND",
                message=f"This {product_u} is missing the surface wind group. Add the wind group.",
                location="wind",
            )
        )
    if ir.get("temp_missing") or ir.get("dewpoint_missing"):
        out.append(
            ConvertIssue(
                severity="error",
                code="MISSING_TEMP_DEWPOINT",
                message=f"This {product_u} is missing temperature/dewpoint (tt/td). Add the temperature group.",
                location="temperature",
            )
        )
    if ir.get("visibility_not_observable"):
        out.append(
            ConvertIssue(
                severity="warning",
                code="VISIBILITY_MISSING_AS_SOLIDUS",
                message=(f"{product_u} encodes missing or temporarily incorrect visibility as //// (or ////SM)."),
                location="visibility",
            )
        )
    if ir.get("cloud_height_incomplete") or ir.get("cloud_amount_not_observable"):
        out.append(
            ConvertIssue(
                severity="warning",
                code="MISSING_MANDATORY_DIGIT_AS_SOLIDUS",
                message=(
                    f"{product_u} uses solidus (/) for a temporarily missing or incorrect cloud height or amount digit."
                ),
                location="cloud",
            )
        )
    return out


def soft_preview_should_fail(issues: list[ConvertIssue]) -> bool:
    """
    Return True when soft-preview must set ok=False for incomplete-token errors.

    Parameters
    ----------
    issues
        Convert issues already attached to the result.

    Returns
    -------
    bool
        True when any soft-fail incomplete code is present at error severity.
    """
    for issue in issues:
        code = str(issue.code or "").strip().upper()
        if code not in INCOMPLETE_TOKEN_SOFT_FAIL_CODES:
            continue
        sev = str(issue.severity or "").strip().lower()
        if sev in {"error", "critical"}:
            return True
    return False


def merge_incomplete_issues(
    existing: list[ConvertIssue],
    incomplete: list[ConvertIssue],
) -> list[ConvertIssue]:
    """
    Append incomplete-token issues that are not already present by code.

    Parameters
    ----------
    existing
        Issues already attached to the convert result.
    incomplete
        Candidate incomplete-token issues from IR flags.

    Returns
    -------
    list[ConvertIssue]
        Merged list (existing first, then new incomplete codes).
    """
    codes = {issue.code for issue in existing}
    out = list(existing)
    for issue in incomplete:
        if issue.code in codes:
            continue
        out.append(issue)
        codes.add(issue.code)
    return out
