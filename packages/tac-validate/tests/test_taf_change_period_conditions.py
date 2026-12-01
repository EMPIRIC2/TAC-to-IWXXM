"""Lint: missing change period and empty TEMPO/BECMG/FM conditions.

[Corpus: product §F15] [Corpus: product §F20] [Corpus: product §F29] [Corpus: domain]
"""

from __future__ import annotations

import pytest
from tac_validate import lint
from tac_validate.taf_prob import ProbGroupKind, classify_probability_group

_OK = "TAF TTPP 081600Z 0818/0918 10012KT 9999 SCT022 TEMPO 0906/0912 7000 SHRA FEW012CB="
_MISSING_TEMPO_PERIOD = "TAF TTPP 081600Z 0818/0918 10012KT 9999 SCT022 TEMPO VRB10G20KT 7000 SHRA="
_MISSING_PROB_TEMPO_PERIOD = "TAF TTPP 081600Z 0818/0918 10012KT 9999 SCT022 PROB40 TEMPO VRB10G20KT 7000 SHRA="
_EMPTY_TEMPO = "TAF TGPY 081600Z 0818/0918 11014KT 9999 FEW020 PROB40 TEMPO 0904/0910="
_EMPTY_BECMG = "TAF TTPP 081600Z 0818/0918 10012KT 9999 SCT022 BECMG 0900/0902="
_MISSING_BECMG_PERIOD = "TAF TTPP 081600Z 0818/0918 10012KT 9999 SCT022 BECMG 08008KT FEW015="
_BECMG_AT = "TAF YUDO 151800Z 1600/1618 13005MPS 9000 BKN020 BECMG AT1603 15010MPS="
_BECMG_TL = "TAF YUDO 151800Z 1600/1618 13005MPS 9000 BKN020 BECMG TL1604 15010MPS="


def _codes(tac: str) -> set[str]:
    return {issue.code for issue in lint(tac, product="TAF").issues}


def test_s_vplus_well_formed_tempo_no_period_or_empty_errors() -> None:
    """S / V+: TEMPO with period and conditions is clean for the new codes."""
    codes = _codes(_OK)
    assert "MISSING_CHANGE_PERIOD" not in codes
    assert "EMPTY_CHANGE_GROUP" not in codes
    assert "TEMPO_PRESENT" in codes


def test_s_vplus_becmg_at_tl_not_missing_period() -> None:
    """S / V+: BECMG AT#### / TL#### are valid App 5 time forms (not MISSING_CHANGE_PERIOD)."""
    for tac in (_BECMG_AT, _BECMG_TL):
        codes = _codes(tac)
        assert "MISSING_CHANGE_PERIOD" not in codes
        assert "EMPTY_CHANGE_GROUP" not in codes
        assert "BECMG_PRESENT" in codes


def test_f_vminus_tempo_missing_period() -> None:
    """F / V-: TEMPO without ddhh/ddhh → MISSING_CHANGE_PERIOD."""
    codes = _codes(_MISSING_TEMPO_PERIOD)
    assert "MISSING_CHANGE_PERIOD" in codes


def test_f_vminus_prob_tempo_missing_period() -> None:
    """F / V-: PROB40 TEMPO without period → MISSING_CHANGE_PERIOD (not INVALID_PROB)."""
    report = lint(_MISSING_PROB_TEMPO_PERIOD, product="TAF")
    codes = {issue.code for issue in report.issues}
    assert "MISSING_CHANGE_PERIOD" in codes
    assert "INVALID_PROB" not in codes


def test_f_vminus_empty_tempo_conditions() -> None:
    """F / V-: TEMPO with period but no conditions → EMPTY_CHANGE_GROUP."""
    codes = _codes(_EMPTY_TEMPO)
    assert "EMPTY_CHANGE_GROUP" in codes


def test_f_vminus_empty_becmg_conditions() -> None:
    """F / V-: BECMG with period but no conditions → EMPTY_CHANGE_GROUP."""
    codes = _codes(_EMPTY_BECMG)
    assert "EMPTY_CHANGE_GROUP" in codes


def test_f_vminus_becmg_missing_period() -> None:
    """F / V-: BECMG without period → MISSING_CHANGE_PERIOD."""
    codes = _codes(_MISSING_BECMG_PERIOD)
    assert "MISSING_CHANGE_PERIOD" in codes


@pytest.mark.parametrize(
    ("tokens", "kind"),
    [
        (["PROB40", "TEMPO", "VRB10G20KT"], ProbGroupKind.MISSING_PERIOD),
        (["PROB40", "TEMPO", "0818/0822", "4000"], ProbGroupKind.TEMPO_OK),
        (["PROB30", "BECMG", "0814/0816"], ProbGroupKind.INVALID),
    ],
)
def test_classify_probability_missing_period_matrix(
    tokens: list[str],
    kind: ProbGroupKind,
) -> None:
    """Unit: PROB+TEMPO without period is MISSING_PERIOD."""
    assert classify_probability_group(tokens, 0) == kind
