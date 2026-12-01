"""Soft-preview notes for incomplete time / visibility / cloud tokens.

TC-F7-003 / TC-F10-001 / Caribbean N13: soft preview must not silently drop
incomplete groups; catalogued codes before hard convert.

[Corpus: product §F7] [Corpus: product §F10] [Corpus: product §F15] [Corpus: tests]
"""

from __future__ import annotations

from tac2iwxxm.convert import convert
from tac2iwxxm.slot_builders.metar_speci import parse_metar_speci
from tac2iwxxm.soft_preview_incomplete import (
    incomplete_issues_from_ir,
    merge_incomplete_issues,
    soft_preview_should_fail,
)

_BD = "2026-10-23"


def test_few_solidus_cloud_height_parsed_not_dropped() -> None:
    """Success: FEW/// keeps a cloud layer with base_not_observable (was silent drop)."""
    ir = parse_metar_speci(
        "METAR TKPK 232100Z 12012KT 9999 FEW/// 29/25 Q1013=",
        product="METAR",
    )
    assert ir.get("cloud_height_incomplete") is True
    assert ir.get("clouds")
    assert ir["clouds"][0].get("base_not_observable") is True


def test_bare_cloud_amount_solidus_flagged() -> None:
    """Success: bare ////// sets cloud_amount_not_observable."""
    ir = parse_metar_speci(
        "METAR TKPK 232100Z 12012KT 9999 ////// 29/25 Q1013=",
        product="METAR",
    )
    assert ir.get("cloud_amount_not_observable") is True
    assert ir.get("cloud_height_incomplete") is True


def test_soft_preview_missing_visibility_emits_catalogued_code() -> None:
    """Validation fail + soft-preview: MISSING_VISIBILITY; ok=False; XML still returned."""
    tac = "METAR TKPK 232100Z 12012KT FEW014CB 29/25 Q1013="
    soft = convert(tac, product="METAR", preview=True, bulletin_date=_BD)
    assert soft.xml is not None
    assert soft.ok is False
    codes = {i.code for i in soft.issues}
    assert "MISSING_VISIBILITY" in codes


def test_soft_preview_cloud_solidus_notes_without_claiming_clean() -> None:
    """Read/query: FEW/// soft preview notes MISSING_MANDATORY_DIGIT_AS_SOLIDUS."""
    tac = "METAR TKPK 232100Z 12012KT 9999 FEW/// 29/25 Q1013="
    soft = convert(tac, product="METAR", preview=True, bulletin_date=_BD)
    assert soft.xml is not None
    codes = {i.code for i in soft.issues}
    assert "MISSING_MANDATORY_DIGIT_AS_SOLIDUS" in codes


def test_soft_preview_speci_cloud_amount_solidus_notes() -> None:
    """SPECI soft-preview: //// cloud amount solidus notes catalogued code (covers METAR|SPECI branch)."""
    tac = "SPECI TKPK 232100Z 12012KT 9999 ////// 29/25 Q1013="
    soft = convert(tac, product="SPECI", preview=True, bulletin_date=_BD)
    assert soft.xml is not None
    codes = {i.code for i in soft.issues}
    assert "MISSING_MANDATORY_DIGIT_AS_SOLIDUS" in codes


def test_hard_convert_missing_visibility_still_ok_with_nil() -> None:
    """Mutation create (hard convert): missing vis still emits; soft-preview-only ok=False."""
    tac = "METAR TKPK 232100Z 12012KT FEW014CB 29/25 Q1013="
    hard = convert(tac, product="METAR", preview=False, bulletin_date=_BD)
    assert hard.ok is True
    assert hard.xml is not None
    assert "nilReason" in hard.xml


def test_incomplete_helper_soft_fail_matrix() -> None:
    """Combinatorial: soft-fail codes vs warning-only solidus."""
    from tac2iwxxm.models.convert_result import ConvertIssue

    assert soft_preview_should_fail([ConvertIssue(severity="error", code="MISSING_VISIBILITY", message="m")])
    assert soft_preview_should_fail([ConvertIssue(severity="critical", code="MISSING_WIND", message="m")])
    assert not soft_preview_should_fail([])
    assert not soft_preview_should_fail(
        [
            ConvertIssue(
                severity="warning",
                code="VISIBILITY_MISSING_AS_SOLIDUS",
                message="m",
            )
        ]
    )
    # Soft-fail catalog code at warning severity must not flip ok=false (branch 118→113).
    assert not soft_preview_should_fail([ConvertIssue(severity="warning", code="MISSING_VISIBILITY", message="m")])
    issues = incomplete_issues_from_ir(
        {"visibility_missing": True, "cloud_height_incomplete": True},
        tac="x",
        product="METAR",
    )
    codes = {i.code for i in issues}
    assert "MISSING_VISIBILITY" in codes
    assert "MISSING_MANDATORY_DIGIT_AS_SOLIDUS" in codes
    solidus_vis = incomplete_issues_from_ir(
        {"visibility_not_observable": True},
        tac="x",
        product="",
    )
    assert any(i.code == "VISIBILITY_MISSING_AS_SOLIDUS" for i in solidus_vis)
    amount_only = incomplete_issues_from_ir(
        {"cloud_amount_not_observable": True},
        tac="x",
        product="SPECI",
    )
    assert any(i.code == "MISSING_MANDATORY_DIGIT_AS_SOLIDUS" for i in amount_only)

    dup = ConvertIssue(severity="error", code="MISSING_VISIBILITY", message="already")
    fresh = ConvertIssue(severity="warning", code="VISIBILITY_MISSING_AS_SOLIDUS", message="new")
    merged = merge_incomplete_issues([dup], [dup, fresh])
    assert len(merged) == 2
    assert merged[0] is dup
    assert merged[1].code == "VISIBILITY_MISSING_AS_SOLIDUS"
