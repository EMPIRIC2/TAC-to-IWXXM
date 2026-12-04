"""Convert integration: MWCR TAF bare TS emits 4678/TS; CB pairing is lint-only.

[Corpus: product §F6] [Corpus: product §F15] [Corpus: product §F20]
"""

from __future__ import annotations

from tac_validate import lint

from tac2iwxxm import convert

_MWCR_TS_NO_CB = "TAF MWCR 081100Z 0812/0912 08009KT 9999 FEW018 SCT040 PROB30 TEMPO 0817/0822 TS="
_MWCR_TS_WITH_CB = "TAF MWCR 081100Z 0812/0912 08009KT 9999 FEW018 SCT040 PROB30 TEMPO 0817/0822 TS FEW016CB="


def test_convert_mwcr_ts_without_cb_still_emits_weather() -> None:
    """Syntax-valid bare TS is significant weather in IWXXM (not a residual drop)."""
    result = convert(_MWCR_TS_NO_CB, product="TAF")
    assert result.ok
    assert result.xml is not None
    assert 'weather xlink:href="http://codes.wmo.int/306/4678/TS"' in result.xml
    assert not any(i.code == "PARTIAL_DECODE" for i in (result.issues or []))


def test_convert_mwcr_ts_with_cb_emits_weather_and_cb() -> None:
    result = convert(_MWCR_TS_WITH_CB, product="TAF")
    assert result.ok
    assert result.xml is not None
    assert 'weather xlink:href="http://codes.wmo.int/306/4678/TS"' in result.xml
    assert "SigConvectiveCloudType/CB" in result.xml


def test_convert_success_and_lint_failure_permutation() -> None:
    """Convert may succeed while lint surfaces TS_WITHOUT_CB on the fail fixture."""
    converted = convert(_MWCR_TS_NO_CB, product="TAF")
    assert converted.ok
    report = lint(_MWCR_TS_NO_CB, product="TAF")
    assert any(i.code == "TS_WITHOUT_CB" for i in report.issues)
    report_ok = lint(_MWCR_TS_WITH_CB, product="TAF")
    assert not any(i.code == "TS_WITHOUT_CB" for i in report_ok.issues)
