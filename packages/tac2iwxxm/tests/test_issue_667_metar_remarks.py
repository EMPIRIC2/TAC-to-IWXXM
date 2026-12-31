"""EV-013 / #667 - METAR remarks must not be silently ignored (TC-F6-013 / UJ-026)."""

from __future__ import annotations

from tac2iwxxm import convert


def test_annex3_emits_remarks_excluded_when_rmk_present() -> None:
    tac = "METAR KJFK 231751Z 18012KT 10SM FEW040 15/07 A3005 RMK AO2 SLP176="
    result = convert(tac, product="METAR", profile="ICAO_2025", iwxxm_version="2025-2")
    assert result.ok
    assert result.xml
    assert "iwxxm-us:Addendum" not in result.xml
    codes = [i.code for i in result.issues]
    assert "REMARKS_EXCLUDED" in codes
    excluded = next(i for i in result.issues if i.code == "REMARKS_EXCLUDED")
    assert excluded.severity == "info"
    assert "RMK" in (excluded.message or "").upper() or "remark" in (excluded.message or "").lower()


def test_annex3_no_remarks_excluded_without_rmk() -> None:
    tac = "METAR KJFK 231751Z 18012KT 10SM FEW040 15/07 A3005="
    result = convert(tac, product="METAR", profile="ICAO_2025", iwxxm_version="2025-2")
    assert result.ok
    assert all(i.code != "REMARKS_EXCLUDED" for i in result.issues)


def test_annex3_speci_emits_remarks_excluded_with_rmk_span() -> None:
    """SPECI follows the same annex3 exclusion bar as METAR (UJ-026)."""
    tac = "SPECI KJFK 231815Z 18015KT 3SM -RA BKN015 14/12 A2998 RMK AO2 P0003="
    result = convert(tac, product="SPECI", profile="ICAO_2025", iwxxm_version="2025-2")
    assert result.ok
    assert result.xml
    assert "iwxxm-us:" not in result.xml
    excluded = next(i for i in result.issues if i.code == "REMARKS_EXCLUDED")
    assert excluded.severity == "info"
    assert excluded.location == "remarks"
    assert excluded.start is not None
    assert excluded.end is not None
    assert tac[excluded.start : excluded.end] == "RMK"
