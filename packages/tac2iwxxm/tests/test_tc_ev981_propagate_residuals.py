"""EV-981 / #981 — propagate decode residuals into remarks / HRT (TC-EV981-001/002/005)."""

from __future__ import annotations

from tac2iwxxm import convert

# Undecoded body token becomes a decode residual; RMK still present for UJ-026 fence.
_TAC_WITH_RESIDUAL = "METAR KJFK 251451Z 18005KT 10SM FEW050 ZZZZ 22/12 A2992 RMK AO2 SLP123="
_TAC_RMK_ONLY = "METAR KJFK 231751Z 18012KT 10SM FEW040 15/07 A3005 RMK AO2 SLP176="


def test_tc_ev981_001_default_off_preserves_annex3_remarks_excluded() -> None:
    """Omitted / false flag must not change annex3 REMARKS_EXCLUDED (UJ-026 fence)."""
    baseline = convert(_TAC_RMK_ONLY, product="METAR", profile="ICAO_2025", iwxxm_version="2025-2")
    omitted = convert(_TAC_RMK_ONLY, product="METAR", profile="ICAO_2025", iwxxm_version="2025-2")
    explicit_off = convert(
        _TAC_RMK_ONLY,
        product="METAR",
        profile="ICAO_2025",
        iwxxm_version="2025-2",
        propagate_residuals_to_remarks=False,
    )
    assert baseline.ok
    assert omitted.ok
    assert explicit_off.ok
    for result in (baseline, omitted, explicit_off):
        codes = [i.code for i in result.issues]
        assert "REMARKS_EXCLUDED" in codes
        assert "RESIDUALS_PROPAGATED_TO_REMARKS" not in codes
        assert result.xml
        assert "humanReadableText" not in result.xml
        assert "ZZZZ" not in (result.xml or "")


def test_tc_ev981_005_profile_default_wire_annex3_off() -> None:
    """The flag is off by default, and gives one note when it is on."""
    default = convert(_TAC_WITH_RESIDUAL, product="METAR")
    assert "RESIDUALS_PROPAGATED_TO_REMARKS" not in [i.code for i in default.issues]
    annex3_on = convert(
        _TAC_WITH_RESIDUAL,
        product="METAR",
        profile="ICAO_2025",
        iwxxm_version="2025-2",
        propagate_residuals_to_remarks=True,
    )
    assert annex3_on.ok
    assert annex3_on.xml
    assert "ZZZZ" not in annex3_on.xml  # no invented annex3 free-text remarks
    assert "humanReadableText" not in annex3_on.xml
    prop = [i for i in annex3_on.issues if i.code == "RESIDUALS_PROPAGATED_TO_REMARKS"]
    assert len(prop) == 1
    assert prop[0].severity == "info"
    msg = (prop[0].message or "").lower()
    assert "no xml" in msg


def test_tc_ev981_flag_on_without_residuals_gives_no_issue() -> None:
    """Remarks that the decoder explains are not residuals."""
    clean = convert(_TAC_RMK_ONLY, product="METAR", propagate_residuals_to_remarks=True)
    assert clean.ok
    assert "RESIDUALS_PROPAGATED_TO_REMARKS" not in [i.code for i in clean.issues]
