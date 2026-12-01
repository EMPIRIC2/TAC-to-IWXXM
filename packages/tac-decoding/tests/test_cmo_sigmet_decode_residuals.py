"""Decode residuals for CMO SIGMET sequence / compound movement / DECR.

[Corpus: product §F9] [Corpus: product §F23] [Corpus: evolve-auto/test-matrix.md]
"""

from __future__ import annotations

from tac_decoding import decode_tac


def test_lettered_cancel_sequence_not_residual() -> None:
    tac = (
        "WCCA31 TTPP 141815\n"
        "TTZP SIGMET A4 VALID 141815/142145 TTPP-\n"
        "TTZP PIARCO FIR CNL SIGMET A3 VALID\n"
        "141545/142145 RMK: TC LORENZO MOV TO KZWY FIR="
    )
    residuals = [item.text for item in decode_tac(tac, product="SIGMET").residuals]
    assert "A3" not in residuals
    assert "A4" not in residuals


def test_compound_movement_and_lettered_seq_not_residual() -> None:
    tac = (
        "WSGY31 SYCJ 251740\n"
        "SYGC SIGMET A3 VALID 251740/252140 SYCJ -\n"
        "SYGC GEORGETOWN FIR EMBD TS OBS AT 1735Z WI N0823 W05945 - N0739 W05848 - "
        "N0700 W05914 - N0548 W05739 - N0528 W05756 - N0728 W06038 - N0823 W05945 "
        "TOP FL560 MOV W-NW NC="
    )
    residual_text = " ".join(item.text for item in decode_tac(tac, product="SIGMET").residuals)
    assert "W-NW" not in residual_text
    assert "A3" not in residual_text.split()
    assert "GEORGETOWN" not in residual_text


def test_decr_intensity_not_residual() -> None:
    tac = (
        "WSCA31 TTPP 251435\n"
        "TTZP SIGMET 3 VALID 251435/251835 TTPP-\n"
        "TTZP PIARCO FIR EMBD TS OBS AT 1410Z WI N1800 W05406 - N1800 W05039 - "
        "N1031 W05542 - N1316 W05936 - N1800 W05406 TOP ABV FL380 STNR DECR="
    )
    residuals = [item.text for item in decode_tac(tac, product="SIGMET").residuals]
    assert "DECR" not in residuals
