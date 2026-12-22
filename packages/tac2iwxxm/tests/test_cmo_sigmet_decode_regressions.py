"""CMO SIGMET decode/convert regressions (TTPP / SYCJ / KKCI).

Covers evolve-auto test-matrix permutations for F23 SIGMET quality:
success, failure, validation pass/fail, and mutation-equivalent update
(CNL of a prior sequence).

[Corpus: product §F23] [Corpus: domain] [Corpus: tests]
[Corpus: evolve-auto/test-matrix.md]
"""

from __future__ import annotations

from pathlib import Path

import pytest
from tac2iwxxm.decode import decode_tac
from tac2iwxxm.slot_builders.sigmet_airmet import parse_sigmet
from tac_validate import lint

from tac2iwxxm import convert

_FIXTURES = Path(__file__).resolve().parent / "fixtures" / "cmo_sigmet"


def _tac(name: str) -> str:
    path = _FIXTURES / name
    assert path.is_file(), path
    return path.read_text(encoding="utf-8")


def test_success_sycj_sequence_and_movement_encoded() -> None:
    """Create + validation pass: SYCJ A1 encodes sequence + MOV W."""
    tac = _tac("sycj_a1_mov_w.tac")
    ir = parse_sigmet(tac)
    assert ir["sequence"] == 1
    assert ir["sequence_label"] == "A1"
    assert ir["motion_dir_deg"] == 270.0
    assert ir["geometry"]["kind"] == "polygon"
    result = convert(tac, product="SIGMET", profile="ICAO_2025", iwxxm_version="2025-2")
    assert result.ok
    assert result.xml is not None
    assert "sequenceNumber>A1<" in result.xml
    assert 'directionOfMotion uom="deg">270' in result.xml
    residuals = [item.text for item in decode_tac(tac, product="SIGMET").residuals]
    assert "A1" not in residuals
    assert "W" not in residuals
    assert "GEORGETOWN" not in residuals


def test_success_sycj_compound_movement_midpoint() -> None:
    """Create + validation pass: W-NW compound movement midpoints to 292.5°."""
    tac = _tac("sycj_a3_mov_wnw.tac")
    ir = parse_sigmet(tac)
    assert ir["sequence"] == 3
    assert ir["sequence_label"] == "A3"
    assert ir["motion_dir_deg"] == 292.5
    result = convert(tac, product="SIGMET", profile="ICAO_2025", iwxxm_version="2025-2")
    assert result.ok
    assert result.xml is not None
    assert "sequenceNumber>A3<" in result.xml
    assert 'directionOfMotion uom="deg">292.5' in result.xml
    residual_text = " ".join(item.text for item in decode_tac(tac, product="SIGMET").residuals)
    assert "W-NW" not in residual_text
    assert "A3" not in residual_text.split()


def test_success_ttpp_decr_maps_to_weaken() -> None:
    """Create + validation pass: DECR outlook encodes WEAKEN (T032 cheap path)."""
    tac = _tac("ttpp_decr.tac")
    ir = parse_sigmet(tac)
    assert ir["intensity_change"] == "WEAKEN"
    result = convert(tac, product="SIGMET", profile="ICAO_2025", iwxxm_version="2025-2")
    assert result.ok
    assert result.xml is not None
    assert 'intensityChange="WEAKEN"' in result.xml
    residuals = [item.text for item in decode_tac(tac, product="SIGMET").residuals]
    assert "DECR" not in residuals


def test_mutation_cnl_with_rmk_tc_accepted() -> None:
    """Update (CNL) + validation pass: RMK with TC must not false-error."""
    tac = _tac("ttpp_cnl_rmk.tac")
    report = lint(tac, product="SIGMET")
    assert report.ok is True
    codes = {issue.code for issue in report.issues}
    assert "SIGMET_CNL" in codes
    assert "INVALID_SIGMET_CNL" not in codes
    ir = parse_sigmet(tac)
    assert ir["cancel"] is True
    assert ir["sequence_label"] == "A4"
    assert ir["cancelled_sequence_label"] == "A3"
    result = convert(tac, product="SIGMET", profile="ICAO_2025", iwxxm_version="2025-2")
    assert result.ok
    assert result.xml is not None
    assert 'isCancelReport="true"' in result.xml
    assert "cancelledReportSequenceNumber>A3<" in result.xml
    residuals = [item.text for item in decode_tac(tac, product="SIGMET").residuals]
    assert "A3" not in residuals
    assert "A4" not in residuals


def test_validation_fail_cnl_with_phenomenon_body() -> None:
    """Create + validation fail: CNL that retains OBS/TS body stays INVALID_SIGMET_CNL."""
    tac = "YUDD SIGMET 3 VALID 101345/101600 YUSO-\nYUDD SHANLON FIR/UIR CNL SIGMET 2 101200/101600 OBSC TS TOP FL390="
    report = lint(tac, product="SIGMET")
    assert report.ok is False
    matched = [issue for issue in report.issues if issue.code == "INVALID_SIGMET_CNL"]
    assert matched
    assert all(issue.severity == "error" for issue in matched)


@pytest.mark.parametrize(
    ("fixture", "sequence", "motion_deg", "speed_kt"),
    [
        ("kkci_foxtrot_20.tac", 20, None, 0),
        ("kkci_alfa_12.tac", 12, 202.5, 10),
    ],
    ids=["foxtrot_stnr", "alfa_ssw"],
)
def test_success_kkci_oceanic_converts(
    fixture: str,
    sequence: int,
    motion_deg: float | None,
    speed_kt: int,
) -> None:
    """Create + validation pass: KKCI oceanic SIGMET converts under ICAO_2025."""
    tac = _tac(fixture)
    ir = parse_sigmet(tac)
    assert ir["sequence"] == sequence
    assert ir["geometry"]["kind"] == "polygon"
    if motion_deg is None:
        stationary = ir.get("stationary") is True
        stopped = ir.get("motion_speed_kt") == 0
        assert stationary or stopped
    else:
        assert ir["motion_dir_deg"] == motion_deg
        assert ir["motion_speed_kt"] == speed_kt
    result = convert(tac, product="SIGMET", profile="ICAO_2025", iwxxm_version="2025-2")
    assert result.ok
    assert result.xml is not None
    assert f"sequenceNumber>{ir['sequence_label']}<" in result.xml
    assert "posList" in result.xml
    assert "translationFailedTAC" not in result.xml


def test_failure_thin_sigmet_quarantines() -> None:
    """Failure mode: WI cue without coordinates → quarantine, not thin IWXXM."""
    tac = _tac("thin_no_geometry.tac")
    with pytest.raises(ValueError, match="missing location"):
        parse_sigmet(tac)
    result = convert(tac, product="SIGMET", profile="ICAO_2025", iwxxm_version="2025-2")
    assert result.ok is True
    assert result.xml is not None
    assert "translationFailedTAC" in result.xml
    assert any(issue.code == "TRANSLATION_FAILED" for issue in result.issues)
    assert "posList" not in result.xml
    assert "AirWxPhenomena/TS" not in result.xml
