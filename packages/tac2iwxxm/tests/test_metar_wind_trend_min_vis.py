"""CMO T026/T028/T031/T060/T065/T066/T068 - wind variation, TREND, min-vis.

[Corpus: product §F9] [Corpus: product §F10] [Corpus: product §F15] [Corpus: domain]
"""

from __future__ import annotations

import re

import pytest
from tac2iwxxm.convert import convert
from tac2iwxxm.slot_builders.metar_speci import parse_metar_speci
from tac_decoding import decode_tac
from tac_validate import lint

_BD = "2026-10-08"

# Caribbean / TTPP-shaped fixtures (CMO test log).
T026_WIND_VAR = "METAR TTPP 072100Z 12008KT 070V160 7000 FEW024 31/24 Q1012 NOSIG="
T028_TREND = "SPECI TTPP 081200Z 09012KT 9999 FEW018 30/24 Q1012 TEMPO 5000 SHRA="
T031_TEMPO_TSRA = "SPECI TBPB 251705Z 08013G26KT 9999 2000NE SHRA VCSH BKN010CB BKN012 28/26 Q1016 TEMPO TSRA="
T060_MIN_VIS = "METAR TTPP 081500Z 09010KT 9999 2000NE FEW018 30/24 Q1013 NOSIG="
T065_MISSING_VIS_TREND = "METAR TTPP 081500Z 09010KT FEW018 30/24 Q1013 TEMPO 2000="
T066_COR_TREND_VIS = "METAR TTPP 081500Z COR 09010KT 9999 FEW018 30/24 Q1013 TEMPO 2000="
T068_MIN_VIS = "SPECI TTPP 081530Z 10012KT 8000 1200NE -RA FEW012 28/24 Q1012="


def _obs_block(xml: str) -> str:
    match = re.search(
        r"<iwxxm:MeteorologicalAerodromeObservation[\s\S]*?</iwxxm:MeteorologicalAerodromeObservation>",
        xml,
    )
    assert match is not None
    return match.group(0)


def _trend_blocks(xml: str) -> list[str]:
    return re.findall(
        r"<iwxxm:MeteorologicalAerodromeTrendForecast[\s\S]*?</iwxxm:MeteorologicalAerodromeTrendForecast>",
        xml,
    )


def test_t026_wind_variation_emits_extremes_not_residual() -> None:
    """Success: dddVddd → extremeClockwise/CounterClockwise; decode explains group."""
    decoded = decode_tac(T026_WIND_VAR, product="METAR")
    assert any(
        "070V160" in str(getattr(s, "explanation", "") or getattr(s, "token", "") or s) for s in decoded.segments
    ) or any(getattr(s, "explanation", "") and "varying" in str(s.explanation).lower() for s in decoded.segments)
    result = convert(T026_WIND_VAR, product="METAR", bulletin_date="2026-10-07")
    assert result.ok is True
    assert result.xml is not None
    assert '<iwxxm:extremeClockwiseWindDirection uom="deg">160</iwxxm:extremeClockwiseWindDirection>' in result.xml
    assert (
        '<iwxxm:extremeCounterClockwiseWindDirection uom="deg">70</iwxxm:extremeCounterClockwiseWindDirection>'
        in result.xml
    )


def test_t028_tempo_trend_coded_in_iwxxm() -> None:
    """Success: TEMPO visibility+weather land in trendForecast, not residual."""
    decoded = decode_tac(T028_TREND, product="SPECI")
    explanations = " ".join(str(getattr(s, "explanation", "") or "") for s in decoded.segments)
    assert "Temporary" in explanations or "TEMPO" in explanations
    assert "Trend visibility" in explanations or "5000" in explanations
    result = convert(T028_TREND, product="SPECI", bulletin_date=_BD)
    assert result.ok is True
    assert result.xml is not None
    trends = _trend_blocks(result.xml)
    assert len(trends) == 1
    assert 'changeIndicator="TEMPORARY_FLUCTUATIONS"' in trends[0]
    assert '<iwxxm:prevailingVisibility uom="m">5000</iwxxm:prevailingVisibility>' in trends[0]
    assert "4678/SHRA" in trends[0]
    obs = _obs_block(result.xml)
    assert "4678/SHRA" not in obs


def test_t031_tempo_tsra_is_trend_weather_not_present() -> None:
    """Success: TEMPO TSRA → trend weather; SHRA stays present weather (VCSH sibling-owned)."""
    result = convert(T031_TEMPO_TSRA, product="SPECI", bulletin_date="2026-10-25")
    assert result.ok is True
    assert result.xml is not None
    obs = _obs_block(result.xml)
    trends = _trend_blocks(result.xml)
    assert len(trends) == 1
    assert "4678/TSRA" in trends[0]
    assert "4678/TSRA" not in obs
    assert "4678/SHRA" in obs
    assert '<iwxxm:minimumVisibility uom="m">2000</iwxxm:minimumVisibility>' in obs
    assert '<iwxxm:minimumVisibilityDirection uom="deg">45</iwxxm:minimumVisibilityDirection>' in obs


@pytest.mark.parametrize(
    ("tac", "product", "metres", "deg"),
    [
        (T060_MIN_VIS, "METAR", "2000", "45"),
        (T068_MIN_VIS, "SPECI", "1200", "45"),
    ],
)
def test_t060_t068_minimum_visibility_with_direction(tac: str, product: str, metres: str, deg: str) -> None:
    """Success: NnnnDD min-vis converts to minimumVisibility + direction."""
    result = convert(tac, product=product, bulletin_date=_BD)
    assert result.ok is True
    assert result.xml is not None
    obs = _obs_block(result.xml)
    assert f'<iwxxm:minimumVisibility uom="m">{metres}</iwxxm:minimumVisibility>' in obs
    assert f'<iwxxm:minimumVisibilityDirection uom="deg">{deg}</iwxxm:minimumVisibilityDirection>' in obs


def test_t065_missing_prevailing_flagged_trend_vis_not_obs() -> None:
    """Validation fail: TEMPO-only vis → MISSING_VISIBILITY; trend holds 2000, obs nil."""
    codes = {i.code for i in lint(T065_MISSING_VIS_TREND, product="METAR").issues}
    assert "MISSING_VISIBILITY" in codes
    ir = parse_metar_speci(T065_MISSING_VIS_TREND, product="METAR")
    assert ir.get("visibility_missing") is True
    assert ir.get("visibility_m") is None
    soft = convert(T065_MISSING_VIS_TREND, product="METAR", preview=True, bulletin_date=_BD)
    assert soft.ok is False
    assert any(i.code == "MISSING_VISIBILITY" for i in soft.issues)
    assert soft.xml is not None
    obs = _obs_block(soft.xml)
    assert "prevailingVisibility" not in obs
    assert "nil/missing" in obs
    trends = _trend_blocks(soft.xml)
    assert len(trends) == 1
    assert '<iwxxm:prevailingVisibility uom="m">2000</iwxxm:prevailingVisibility>' in trends[0]


def test_t066_cor_dual_prevailing_is_obs_plus_trend_not_duplicate_obs() -> None:
    """Success/mutation COR: one obs prevailing + one trend prevailing (not two in observation)."""
    result = convert(T066_COR_TREND_VIS, product="METAR", bulletin_date=_BD)
    assert result.ok is True
    assert result.xml is not None
    obs = _obs_block(result.xml)
    trends = _trend_blocks(result.xml)
    obs_pv = re.findall(r'<iwxxm:prevailingVisibility uom="m">(\d+)</iwxxm:prevailingVisibility>', obs)
    trend_pv = re.findall(r'<iwxxm:prevailingVisibility uom="m">(\d+)</iwxxm:prevailingVisibility>', trends[0])
    assert obs_pv == ["10000"]
    assert trend_pv == ["2000"]
    assert result.xml.count("prevailingVisibility") >= 2


def test_t065_hard_convert_still_emits_nil_observation() -> None:
    """Mutation create (hard convert): missing obs vis still emits nilReason; trend intact."""
    hard = convert(T065_MISSING_VIS_TREND, product="METAR", preview=False, bulletin_date=_BD)
    assert hard.ok is True
    assert hard.xml is not None
    obs = _obs_block(hard.xml)
    assert 'nilReason="http://codes.wmo.int/common/nil/missing"' in obs
    assert _trend_blocks(hard.xml)


_TEMPO_SLASH_VIS = "METAR KJFK 231751Z AUTO 18012KT FEW040 15/07 A3005 TEMPO ////="


def test_tempo_only_slash_vis_keeps_not_observable() -> None:
    """Success (#1562): TEMPO-only //// → notObservable; not MISSING_VISIBILITY soft-fail."""
    ir = parse_metar_speci(_TEMPO_SLASH_VIS, product="METAR")
    assert ir.get("visibility_not_observable") is True
    assert ir.get("visibility_missing") is not True
    result = convert(_TEMPO_SLASH_VIS, product="METAR", bulletin_date="2026-11-23")
    assert result.ok is True
    assert result.xml is not None
    assert 'nilReason="http://codes.wmo.int/common/nil/notObservable"' in result.xml
    soft = convert(_TEMPO_SLASH_VIS, product="METAR", preview=True, bulletin_date="2026-11-23")
    assert soft.ok is True
    assert not any(i.code == "MISSING_VISIBILITY" for i in soft.issues)
