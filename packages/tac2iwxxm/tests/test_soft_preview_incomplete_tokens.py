"""Soft-preview notes for incomplete time / visibility / cloud tokens.

TC-F7-003 / TC-F10-001 / Caribbean N13: soft preview must not silently drop
incomplete groups; catalogued codes before hard convert.

[Corpus: product §F7] [Corpus: product §F10] [Corpus: product §F15] [Corpus: tests]
"""

from __future__ import annotations

from tac2iwxxm.convert import convert
from tac2iwxxm.models.convert_result import ConvertIssue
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


def test_soft_preview_should_fail_severity_gate() -> None:
    """V±: soft-fail only for error/critical incomplete codes (identity True/False, not truthiness)."""
    assert soft_preview_should_fail([ConvertIssue(severity="error", code="MISSING_VISIBILITY", message="m")]) is True
    assert soft_preview_should_fail([ConvertIssue(severity="critical", code="MISSING_WIND", message="m")]) is True
    # Empty / warning-only / soft-fail code at warning → exact False (kills return→None and False→True).
    assert soft_preview_should_fail([]) is False
    assert (
        soft_preview_should_fail([ConvertIssue(severity="warning", code="VISIBILITY_MISSING_AS_SOLIDUS", message="m")])
        is False
    )
    assert soft_preview_should_fail([ConvertIssue(severity="warning", code="MISSING_VISIBILITY", message="m")]) is False
    # Falsy code/severity defaults must still normalize (kills ``or``→``and`` on strip helpers).
    assert soft_preview_should_fail([ConvertIssue(severity="error", code="", message="m")]) is False
    assert soft_preview_should_fail([ConvertIssue(severity="", code="MISSING_QNH", message="m")]) is False


def test_incomplete_issues_from_ir_create_and_product_default() -> None:
    """Mutation create: IR flags → catalogued issues; empty product defaults to METAR in copy."""
    empty = incomplete_issues_from_ir({}, tac="x", product="METAR")
    assert empty == []
    assert isinstance(empty, list)

    both = incomplete_issues_from_ir(
        {"visibility_missing": True, "cloud_height_incomplete": True},
        tac="x",
        product="METAR",
    )
    assert isinstance(both, list)
    codes = {i.code for i in both}
    assert codes == {"MISSING_VISIBILITY", "MISSING_MANDATORY_DIGIT_AS_SOLIDUS"}
    assert all(i.message.startswith("This METAR") or "METAR uses" in i.message for i in both)

    # product="" must still label METAR (kills ``product or "METAR"`` → ``and``).
    solidus_vis = incomplete_issues_from_ir(
        {"visibility_not_observable": True},
        tac="x",
        product="",
    )
    assert len(solidus_vis) == 1
    assert solidus_vis[0].code == "VISIBILITY_MISSING_AS_SOLIDUS"
    assert solidus_vis[0].message.startswith("METAR encodes")

    amount_only = incomplete_issues_from_ir(
        {"cloud_amount_not_observable": True},
        tac="x",
        product="SPECI",
    )
    assert len(amount_only) == 1
    assert amount_only[0].code == "MISSING_MANDATORY_DIGIT_AS_SOLIDUS"
    assert "SPECI uses" in amount_only[0].message

    height_only = incomplete_issues_from_ir(
        {"cloud_height_incomplete": True},
        tac="x",
        product="METAR",
    )
    assert len(height_only) == 1
    assert height_only[0].code == "MISSING_MANDATORY_DIGIT_AS_SOLIDUS"


def test_merge_incomplete_issues_create_once_skip_duplicate() -> None:
    """Mutation create/update: append new codes once; skip duplicates by code."""
    dup = ConvertIssue(severity="error", code="MISSING_VISIBILITY", message="already")
    fresh = ConvertIssue(severity="warning", code="VISIBILITY_MISSING_AS_SOLIDUS", message="new")
    third = ConvertIssue(severity="warning", code="MISSING_MANDATORY_DIGIT_AS_SOLIDUS", message="cloud")

    merged = merge_incomplete_issues([dup], [dup, fresh, third, fresh])
    assert isinstance(merged, list)
    assert merged is not None
    assert [i.code for i in merged] == [
        "MISSING_VISIBILITY",
        "VISIBILITY_MISSING_AS_SOLIDUS",
        "MISSING_MANDATORY_DIGIT_AS_SOLIDUS",
    ]
    assert merged[0] is dup

    # Update with nothing new keeps existing identity/order.
    again = merge_incomplete_issues(merged, [dup, fresh])
    assert again == merged
    assert len(again) == 3

    # Delete-equivalent: merge from empty existing creates the incomplete set.
    created = merge_incomplete_issues([], [fresh, third])
    assert [i.code for i in created] == [
        "VISIBILITY_MISSING_AS_SOLIDUS",
        "MISSING_MANDATORY_DIGIT_AS_SOLIDUS",
    ]
