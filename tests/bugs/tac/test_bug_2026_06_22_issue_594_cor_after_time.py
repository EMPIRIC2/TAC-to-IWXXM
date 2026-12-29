"""BUG-2026-06-22 - GitHub #594: ICAO COR-after-time METAR conversion.

COR before station and COR after time both emit ``reportStatus="CORRECTION"``.
"""

from __future__ import annotations

import pytest

from tac2iwxxm import convert

COR_AFTER_TIME_TAC = "METAR FAOR 101200Z COR 33003KT CAVOK 04/M00 Q1023="
COR_BEFORE_STATION_TAC = "METAR COR FAOR 101200Z 33003KT CAVOK 04/M00 Q1023="


@pytest.mark.parametrize("tac", [COR_AFTER_TIME_TAC, COR_BEFORE_STATION_TAC])
def test_bug_594_cor_marks_report_as_correction(tac: str) -> None:
    result = convert(tac, product="METAR")
    assert result.ok, result.issues
    assert "translationFailedTAC" not in result.xml
    assert 'reportStatus="CORRECTION"' in result.xml


def test_bug_594_failure_does_not_mention_gifts() -> None:
    """Cutover regression: conversion failures must not mention gifts imports."""
    result = convert("NOT A METAR", product="METAR")
    assert not result.ok
    assert "gifts" not in str(result.issues).lower()
