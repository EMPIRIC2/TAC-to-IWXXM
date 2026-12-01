"""CMO TAF: WMO heading peel + change-group emit (Caribbean stations).

[Corpus: product §F6] [Corpus: product §F20] [Corpus: product §F15] [Corpus: tests]
"""

from __future__ import annotations

from pathlib import Path

import pytest
from tac2iwxxm.bulletin import split_bulletin
from tac2iwxxm.heading_paste import HeadingPasteError, reports_for_convert
from tac2iwxxm.slot_builders.taf import parse_taf

from tac2iwxxm import convert

_FIX = Path(__file__).resolve().parent / "fixtures" / "cmo_taf_change"
_DATE = "2026-06-08"


def _tac(name: str) -> str:
    return (_FIX / name).read_text(encoding="utf-8").strip()


@pytest.mark.parametrize(
    ("fixture", "station"),
    [
        ("ttpp_heading_tempo_missing_period.tac", "TTPP"),
        ("ttcp_heading_tempo_missing_period.tac", "TTCP"),
        ("tupj_heading_tempo_ok.tac", "TUPJ"),
        ("tgpy_empty_tempo.tac", "TGPY"),
        ("tkpk_newline_tempo.tac", "TKPK"),
        ("tlpl_heading_prob_tempo.tac", "TLPL"),
        ("tkpn_fm_becmg.tac", "TKPN"),
    ],
    ids=["ttpp", "ttcp", "tupj", "tgpy", "tkpk", "tlpl", "tkpn"],
)
def test_s_heading_on_parses_and_converts(fixture: str, station: str) -> None:
    """S / V+: heading-on Caribbean TAF peels and converts without empty_bulletin."""
    text = _tac(fixture)
    peeled = reports_for_convert(text, "TAF")
    assert peeled is not None
    assert peeled.reports
    report = peeled.reports[0][0]
    assert report.upper().startswith("TAF")
    assert station in report
    split = split_bulletin(text, product="TAF")
    assert split.meta.ahl.startswith("FT") or split.meta.ahl.startswith("FC")
    result = convert(report, product="TAF", bulletin_date=_DATE)
    assert result.xml is not None
    assert station in result.xml
    assert "iwxxm:TAF" in result.xml or "TAF" in result.xml


def test_s_heading_off_ttpp_still_converts() -> None:
    """S: same TTPP body without AHL converts."""
    body = "\n".join(_tac("ttpp_heading_tempo_missing_period.tac").splitlines()[1:])
    assert reports_for_convert(body, "TAF") is None
    result = convert(body, product="TAF", bulletin_date=_DATE)
    assert result.xml is not None
    assert "TTPP" in result.xml


def test_f_heading_only_still_empty_bulletin() -> None:
    """F / V-: AHL with no TAF body stays empty_bulletin."""
    with pytest.raises(HeadingPasteError) as caught:
        reports_for_convert("FTCA31 TTPP 081600\n", "TAF")
    assert caught.value.code == "empty_bulletin"


def test_s_ttpp_tempo_not_collapsed_into_becmg() -> None:
    """S: TEMPO without period still emits a change group (not absorbed by BECMG)."""
    ir = parse_taf(_tac("ttpp_heading_tempo_missing_period.tac"), product="TAF")
    changes = ir["change_forecasts"]
    indicators = [c["change_indicator"] for c in changes]
    assert indicators.count("BECOMING") == 2
    assert any("PROBABILITY_40" in ind for ind in indicators)
    tempo = next(c for c in changes if "PROBABILITY_40" in c["change_indicator"])
    assert tempo.get("period_missing") is True
    assert "SHRA" in tempo.get("weather", [])
    assert tempo.get("visibility_m") == 7000
    becmg0 = next(c for c in changes if c["change_indicator"] == "BECOMING")
    assert "SHRA" not in becmg0.get("weather", [])
    xml = convert(_tac("ttpp_heading_tempo_missing_period.tac"), product="TAF", bulletin_date=_DATE).xml
    assert xml is not None
    assert "TEMPORARY_FLUCTUATIONS" in xml or "PROBABILITY_40" in xml
    assert xml.count("<iwxxm:changeForecast") >= 3


def test_s_ttcp_bare_tempo_emits_temporary() -> None:
    """S: bare TEMPO without period is a TEMPORARY_FLUCTUATIONS group."""
    ir = parse_taf(_tac("ttcp_heading_tempo_missing_period.tac"), product="TAF")
    changes = ir["change_forecasts"]
    tempo = next(c for c in changes if c["change_indicator"] == "TEMPORARY_FLUCTUATIONS")
    assert tempo.get("period_missing") is True
    assert "SHRA" in tempo.get("weather", [])
    becmgs = [c for c in changes if c["change_indicator"] == "BECOMING"]
    assert all("SHRA" not in c.get("weather", []) for c in becmgs)


def test_s_tupj_tempo_with_period_in_iwxxm() -> None:
    """S / V+: well-formed TEMPO periods emit TEMPORARY_FLUCTUATIONS in IWXXM."""
    result = convert(_tac("tupj_heading_tempo_ok.tac"), product="TAF", bulletin_date=_DATE)
    assert result.xml is not None
    assert "TEMPORARY_FLUCTUATIONS" in result.xml
    assert "PROBABILITY_40_TEMPORARY_FLUCTUATIONS" in result.xml
    assert result.xml.count("<iwxxm:changeForecast") >= 2


def test_s_tgpy_empty_tempo_still_change_group() -> None:
    """S: TEMPO with period but no conditions remains a change group (lint elsewhere)."""
    ir = parse_taf(_tac("tgpy_empty_tempo.tac"), product="TAF")
    changes = ir["change_forecasts"]
    tempo = next(c for c in changes if "PROBABILITY_40" in c["change_indicator"])
    assert tempo.get("conditions_missing") is True
    assert tempo.get("period_missing") is not True
    xml = convert(_tac("tgpy_empty_tempo.tac"), product="TAF", bulletin_date=_DATE).xml
    assert xml is not None
    assert "PROBABILITY_40_TEMPORARY_FLUCTUATIONS" in xml


def test_s_newline_before_change_group_tkpk() -> None:
    """S: newline-before-TEMPO joins and emits change groups."""
    ir = parse_taf(_tac("tkpk_newline_tempo.tac"), product="TAF")
    changes = ir["change_forecasts"]
    assert any(c["change_indicator"] == "TEMPORARY_FLUCTUATIONS" for c in changes)
    assert any("PROBABILITY_40" in c["change_indicator"] for c in changes)
    xml = convert(_tac("tkpk_newline_tempo.tac"), product="TAF", bulletin_date=_DATE).xml
    assert xml is not None
    assert "TEMPORARY_FLUCTUATIONS" in xml


def test_s_tkpn_fm_and_becmg_emit() -> None:
    """S: FM + BECMG on new lines emit FROM and BECOMING."""
    ir = parse_taf(_tac("tkpn_fm_becmg.tac"), product="TAF")
    indicators = {c["change_indicator"] for c in ir["change_forecasts"]}
    assert "FROM" in indicators
    assert "BECOMING" in indicators
    xml = convert(_tac("tkpn_fm_becmg.tac"), product="TAF", bulletin_date=_DATE).xml
    assert xml is not None
    assert 'changeIndicator="FROM"' in xml
    assert 'changeIndicator="BECOMING"' in xml


def test_s_tlpl_heading_prob_tempo() -> None:
    """S: TLPL heading + PROB40 TEMPO with period converts."""
    result = convert(_tac("tlpl_heading_prob_tempo.tac"), product="TAF", bulletin_date=_DATE)
    assert result.xml is not None
    assert "TLPL" in result.xml
    assert "PROBABILITY_40_TEMPORARY_FLUCTUATIONS" in result.xml
