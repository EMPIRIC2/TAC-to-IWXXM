"""T025 — RMKS remarks marker alias + enablement matrix (annex3 / US).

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
_TAC_FREE = "METAR KJFK 231751Z 18012KT 10SM CLR 15/07 A3005 RMKS AO2 WND DATA ESTMD="


def test_is_remarks_marker_accepts_rmk_and_rmks() -> None:
    assert is_remarks_marker("RMK")
    assert is_remarks_marker("rmks")
    assert not is_remarks_marker("RMKX")


def test_decode_rmks_is_not_residual() -> None:
    decoded = decode_tac(_TAC_RMKS, product="METAR")
    residual_texts = {r.text.upper() for r in decoded.residuals if r.text}
    assert "RMKS" not in residual_texts


@pytest.mark.parametrize(
    ("profile", "include", "expect_codes", "expect_ao2"),
    [
        ("annex3", True, {"REMARKS_EXCLUDED"}, False),
        ("annex3", False, {"REMARKS_EXCLUDED"}, False),
        ("US_FAA_NWS", True, {"REMARKS_RETAINED"}, True),
        ("US_FAA_NWS", False, {"REMARKS_EXCLUDED"}, True),
        ("ICAO_2025", True, {"REMARKS_EXCLUDED"}, False),
    ],
)
def test_rmks_convert_profile_flag_matrix(
    profile: str,
    include: bool,
    expect_codes: set[str],
    expect_ao2: bool,
) -> None:
    result = convert(
        _TAC_RMKS,
        product="METAR",
        profile=profile,
        include_national_remarks=include,
    )
    assert result.ok
    codes = {i.code for i in result.issues}
    assert expect_codes <= codes
    assert ("AO2" in (result.xml or "")) is expect_ao2
    assert "REMARKS_MARKER_RESIDUAL" not in codes


def test_rmks_us_keeps_free_text_when_enabled() -> None:
    kept = convert(
        _TAC_FREE,
        product="METAR",
        profile="US_FAA_NWS",
        include_national_remarks=True,
    )
    omitted = convert(
        _TAC_FREE,
        product="METAR",
        profile="US_FAA_NWS",
        include_national_remarks=False,
    )
    assert kept.ok
    assert omitted.ok
    assert "REMARKS_RETAINED" in {i.code for i in kept.issues}
    assert "WND DATA ESTMD" in (kept.xml or "")
    assert "REMARKS_EXCLUDED" in {i.code for i in omitted.issues}
    assert "WND DATA ESTMD" not in (omitted.xml or "")


def test_rmk_and_rmks_parity_on_us() -> None:
    rmk = convert(_TAC_RMK, product="METAR", profile="US_FAA_NWS", include_national_remarks=True)
    rmks = convert(_TAC_RMKS, product="METAR", profile="US_FAA_NWS", include_national_remarks=True)
    assert rmk.ok
    assert rmks.ok
    assert bool((rmk.ir or {}).get("remarks_present"))
    assert bool((rmks.ir or {}).get("remarks_present"))
    assert "AO2" in (rmk.xml or "")
    assert "AO2" in (rmks.xml or "")


def test_rmkx_residual_emits_remarks_marker_residual() -> None:
    result = convert(
        _TAC_RMKX,
        product="METAR",
        profile="US_FAA_NWS",
        include_national_remarks=True,
    )
    codes = {i.code for i in result.issues}
    assert "REMARKS_MARKER_RESIDUAL" in codes
    assert "PARTIAL_DECODE" in codes
    assert "REMARKS_RETAINED" not in codes
