"""T025 — RMKS remarks marker alias + enablement matrix.

[Corpus: product F21/F35] [Corpus: domain]
"""

from __future__ import annotations

import pytest
from tac_decoding import decode_tac
from tac_decoding.remarks_decode import is_remarks_marker

from tac2iwxxm import convert

_TAC_RMKS = "METAR KJFK 231751Z 18012KT 10SM CLR 15/07 A3005 RMKS AO2 SLP176="
_TAC_RMK = "METAR KJFK 231751Z 18012KT 10SM CLR 15/07 A3005 RMK AO2 SLP176="
_TAC_RMKX = "METAR KJFK 231751Z 18012KT 10SM CLR 15/07 A3005 RMKX AO2 SLP176="


def test_is_remarks_marker_accepts_rmk_and_rmks() -> None:
    assert is_remarks_marker("RMK")
    assert is_remarks_marker("rmks")
    assert not is_remarks_marker("RMKX")


def test_decode_rmks_is_not_residual() -> None:
    decoded = decode_tac(_TAC_RMKS, product="METAR")
    residual_texts = {r.text.upper() for r in decoded.residuals if r.text}
    assert "RMKS" not in residual_texts


@pytest.mark.parametrize(
    ("profile", "include"),
    [
        ("annex3", True),
        ("annex3", False),
        ("ICAO_2025", True),
    ],
)
def test_rmks_convert_profile_flag_matrix(
    profile: str,
    include: bool,
) -> None:
    result = convert(
        _TAC_RMKS,
        product="METAR",
        profile=profile,
        include_national_remarks=include,
    )
    assert result.ok
    codes = {i.code for i in result.issues}
    assert "REMARKS_EXCLUDED" in codes
    assert "AO2" not in (result.xml or "")
    assert "REMARKS_MARKER_RESIDUAL" not in codes


def test_rmk_and_rmks_parity() -> None:
    rmk = convert(_TAC_RMK, product="METAR")
    rmks = convert(_TAC_RMKS, product="METAR")
    assert rmk.ok
    assert rmks.ok
    assert bool((rmk.ir or {}).get("remarks_present"))
    assert bool((rmks.ir or {}).get("remarks_present"))
    assert [i.code for i in rmk.issues] == [i.code for i in rmks.issues]


def test_rmkx_residual_emits_remarks_marker_residual() -> None:
    result = convert(
        _TAC_RMKX,
        product="METAR",
    )
    codes = {i.code for i in result.issues}
    assert "REMARKS_MARKER_RESIDUAL" in codes
    assert "PARTIAL_DECODE" in codes
