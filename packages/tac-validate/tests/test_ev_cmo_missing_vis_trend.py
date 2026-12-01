"""CMO T065 - MISSING_VISIBILITY ignores TEMPO/BECMG/NOSIG trend visibility.

[Corpus: product §F15] [Corpus: domain]
"""

from __future__ import annotations

from tac_validate import lint
from tac_validate.detectors.models import PreprocessSpec
from tac_validate.detectors.window import _prepare_window

_T065 = "METAR TTPP 081500Z 09010KT FEW018 30/24 Q1013 TEMPO 2000="
_T065_PASS = "METAR TTPP 081500Z 09010KT 9999 FEW018 30/24 Q1013 TEMPO 2000="
_T065_BECMG = "METAR TTPP 081500Z 09010KT FEW018 30/24 Q1013 BECMG 2000="
_PLAIN_MISSING = "METAR TTPP 081500Z 09010KT FEW018 30/24 Q1013="


def test_before_any_cuts_at_earliest_marker() -> None:
    window, _ = _prepare_window(
        "METAR X 09010KT FEW018 TEMPO 2000 RMK FOO",
        PreprocessSpec(before_any=("RMK", "TEMPO", "BECMG", "NOSIG"), strip_terminator=True),
    )
    assert "TEMPO" not in window
    assert "2000" not in window
    assert "FEW018" in window


def test_t065_lint_missing_visibility_when_only_trend_vis() -> None:
    codes = {i.code for i in lint(_T065, product="METAR").issues}
    assert "MISSING_VISIBILITY" in codes


def test_t065_pass_when_obs_has_prevailing() -> None:
    codes = {i.code for i in lint(_T065_PASS, product="METAR").issues}
    assert "MISSING_VISIBILITY" not in codes


def test_becmg_only_vis_also_flags_missing() -> None:
    codes = {i.code for i in lint(_T065_BECMG, product="METAR").issues}
    assert "MISSING_VISIBILITY" in codes


def test_plain_missing_still_flags() -> None:
    codes = {i.code for i in lint(_PLAIN_MISSING, product="METAR").issues}
    assert "MISSING_VISIBILITY" in codes
