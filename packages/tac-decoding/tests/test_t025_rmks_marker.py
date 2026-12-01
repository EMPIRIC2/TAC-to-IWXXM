"""T025 — decode recognizes RMKS as remarks marker (not residual)."""

from __future__ import annotations

from tac_decoding import decode_tac
from tac_decoding.remarks_decode import decode_remarks, is_remarks_marker, segment_remarks

_TAC = "METAR KJFK 231751Z 18012KT 10SM CLR 15/07 A3005 RMKS AO2 SLP176="


def test_segment_remarks_opens_on_rmks() -> None:
    spans = segment_remarks(_TAC)
    assert spans
    assert spans[0][2].upper() == "RMKS"


def test_decode_remarks_marks_rmks_as_marker() -> None:
    result = decode_remarks(_TAC)
    assert result.has_remarks
    assert result.groups[0].family == "marker"
    assert result.groups[0].valid is True


def test_decode_tac_rmks_not_residual() -> None:
    decoded = decode_tac(_TAC, product="METAR")
    assert not any((r.text or "").upper() == "RMKS" for r in decoded.residuals)
    assert is_remarks_marker("RMKS")
