"""Lint flags bare ////// cloud amount as solidus incomplete digit.

TC-F15 / Caribbean MKJP cluster: cloud height/amount solidus must not be silent.

[Corpus: product §F15] [Corpus: domain] [Corpus: tests]
"""

from __future__ import annotations

from tac_validate.api import lint_with_profile


def test_bare_six_slash_cloud_emits_mandatory_solidus() -> None:
    """Validation success path for detection: ////// → MISSING_MANDATORY_DIGIT_AS_SOLIDUS."""
    tac = "METAR TKPK 232100Z 12012KT 9999 ////// 29/25 Q1013="
    report = lint_with_profile(tac, product="METAR", profile="annex3")
    codes = {i.code for i in report.issues}
    assert "MISSING_MANDATORY_DIGIT_AS_SOLIDUS" in codes


def test_few_solidus_height_still_flagged() -> None:
    """Validation: FEW/// remains MISSING_MANDATORY_DIGIT_AS_SOLIDUS."""
    tac = "METAR TKPK 232100Z 12012KT 9999 FEW/// 29/25 Q1013="
    report = lint_with_profile(tac, product="METAR", profile="annex3")
    codes = {i.code for i in report.issues}
    assert "MISSING_MANDATORY_DIGIT_AS_SOLIDUS" in codes
