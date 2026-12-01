"""CMO SIGMET CNL with RMK must lint as SIGMET_CNL (not INVALID_SIGMET_CNL).

[Corpus: product §F23] [Corpus: domain] [Corpus: evolve-auto/test-matrix.md]
"""

from __future__ import annotations

from pathlib import Path

from tac_validate import lint

_FIXTURE = Path(__file__).resolve().parent / "fixtures" / "accept" / "sigmet_cmo_cnl_rmk.tac"


def test_cnl_rmk_tc_is_info_not_error() -> None:
    """Validation success: ICAO CNL + RMK: TC … is accepted."""
    tac = _FIXTURE.read_text(encoding="utf-8")
    report = lint(tac, product="SIGMET")
    assert report.ok is True
    codes = {(issue.severity, issue.code) for issue in report.issues}
    assert ("info", "SIGMET_CNL") in codes
    assert not any(code == "INVALID_SIGMET_CNL" for _, code in codes)


def test_cnl_with_embedded_ts_still_errors() -> None:
    """Validation failure: CNL retaining phenomenon body remains error."""
    tac = "YUDD SIGMET 3 VALID 101345/101600 YUSO-\nYUDD SHANLON FIR/UIR CNL SIGMET 2 101200/101600 OBSC TS TOP FL390="
    report = lint(tac, product="SIGMET")
    assert report.ok is False
    assert any(issue.code == "INVALID_SIGMET_CNL" for issue in report.issues)
