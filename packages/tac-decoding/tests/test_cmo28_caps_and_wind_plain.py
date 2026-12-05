"""CMO-28: caps-only paste robustness + plain-language wind wording (not WINDS).

SX tester: all-caps METAR must convert/decode; decode summary uses plain
\"Surface wind…\" (F9), not the TAC token \"WINDS\".

[Corpus: product §F9] [Corpus: tests] [Corpus: domain]
"""

from __future__ import annotations

from tac2iwxxm.convert import convert
from tac_decoding import decode_tac

_CAPS_METAR = "METAR TNCM 081200Z 14006KT 9999 FEW020 28/24 Q1013="
_LOWER_TWIN = _CAPS_METAR.lower()


def test_cmo28_caps_only_metar_converts() -> None:
    """S / V+: all-caps Caribbean METAR converts without TRANSLATION_FAILED."""
    result = convert(_CAPS_METAR, product="METAR", profile="ICAO_2025", iwxxm_version="2025-2")
    assert result.ok
    assert result.xml is not None
    assert "meanWindSpeed" in result.xml
    assert not any(i.code == "TRANSLATION_FAILED" for i in result.issues)


def test_cmo28_caps_and_lower_decode_match() -> None:
    """S / V+: caps and lower keyword twins share the same plain-language wind clause."""
    caps = decode_tac(_CAPS_METAR, product="METAR")
    lower = decode_tac(_LOWER_TWIN, product="METAR")
    assert "surface wind" in caps.summary.lower()
    assert "winds" not in caps.summary.lower()
    assert caps.summary.lower().count("surface wind") == 1
    # Case-fold of METAR/SPECI keywords must not change the wind clause wording.
    assert "surface wind from 140" in caps.summary.lower()
    assert "surface wind from 140" in lower.summary.lower()


def test_cmo28_heading_plus_caps_metar_still_decodes_wind() -> None:
    """S / V+: WMO AHL + caps METAR still yields Surface wind in the summary."""
    bulletin = "SAAN31 TNCM 081200\n" + _CAPS_METAR
    decoded = decode_tac(bulletin, product="METAR")
    assert "surface wind" in decoded.summary.lower()
    assert "winds" not in decoded.summary.lower()
