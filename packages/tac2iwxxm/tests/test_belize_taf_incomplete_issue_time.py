"""Belize TAF incomplete issue time — convert fail-closed + soft-preview.

MANUAL_INPUT_5 / TAFMZBZ1: ``15055Z`` must not silently become ``151055Z``.

[Corpus: product §F6/F10/F20] [Corpus: tests]
"""

from __future__ import annotations

import pytest
from tac2iwxxm.convert import convert
from tac2iwxxm.slot_builders.taf import parse_taf

_GOOD = "TAF MZBZ 151055Z 1512/1618 09010KT 9999 FEW020 SCT040="
_TRUNCATED = "TAF MZBZ 15055Z 1512/1618 09010KT 9999 FEW020 SCT040="
_MISSING_Z = "TAF MZBZ 151055 1512/1618 09010KT 9999 FEW020 SCT040="


def test_parse_taf_rejects_truncated_15055z_with_plain_message() -> None:
    """F: parse raises plain-language incomplete issue-time error."""
    with pytest.raises(ValueError, match=r"15055Z.*incomplete"):
        parse_taf(_TRUNCATED)


def test_convert_hard_quarantines_with_clear_translation_failed() -> None:
    """F / create+validation fail: hard convert quarantine + clear message."""
    result = convert(_TRUNCATED, product="TAF")
    assert any(i.code == "TRANSLATION_FAILED" for i in result.issues)
    issue = next(i for i in result.issues if i.code == "TRANSLATION_FAILED")
    assert "15055Z" in issue.message
    assert "ddhhmmZ" in issue.message
    assert "151055Z" not in issue.message
    assert "translationFailedTAC" in result.xml
    assert "15055Z" in result.xml


def test_convert_preview_surfaces_incomplete_issue_time_code() -> None:
    """F / soft-preview: ok=false with INCOMPLETE_ISSUE_TIME (not cryptic header)."""
    result = convert(_TRUNCATED, product="TAF", preview=True)
    assert result.ok is False
    assert any(i.code == "INCOMPLETE_ISSUE_TIME" for i in result.issues)
    issue = next(i for i in result.issues if i.code == "INCOMPLETE_ISSUE_TIME")
    assert "15055Z" in issue.message
    assert "unable to parse TAF header" not in issue.message


def test_convert_success_with_valid_151055z() -> None:
    """S / V+: valid issue time converts without time issues."""
    result = convert(_GOOD, product="TAF")
    assert result.ok is True
    assert result.xml
    assert "translationFailedTAC" not in result.xml
    assert not any(i.code in {"INCOMPLETE_ISSUE_TIME", "TRANSLATION_FAILED", "PARSE_ERROR"} for i in result.issues)


def test_convert_preview_missing_z_is_incomplete() -> None:
    """V-: missing trailing Z also maps to INCOMPLETE_ISSUE_TIME in preview."""
    result = convert(_MISSING_Z, product="TAF", preview=True)
    assert result.ok is False
    assert any(i.code == "INCOMPLETE_ISSUE_TIME" for i in result.issues)
