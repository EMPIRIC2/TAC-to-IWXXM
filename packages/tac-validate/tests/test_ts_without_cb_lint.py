"""TS as significant weather + TS_WITHOUT_CB lint (F15/F20 / WMO-No. 782 §26).

MWCR Caribbean fixtures: bare TS must decode as weather (not residual) and
must warn when the same TAF segment omits CB.

[Corpus: product §F15] [Corpus: product §F20] [Corpus: domain]
"""

from __future__ import annotations

from tac_decoding import decode_tac
from tac_validate import lint
from tac_validate.issue_registry import by_code
from tac_validate.product_rules_pkg._common.patterns import _WX_SIGNIFICANT

# CMO week-1 MWCR: PROB30 TEMPO … TS without CB (fail) / with CB (pass).
_MWCR_TS_NO_CB = "TAF MWCR 081100Z 0812/0912 08009KT 9999 FEW018 SCT040 PROB30 TEMPO 0817/0822 TS="
_MWCR_TS_WITH_CB = "TAF MWCR 081100Z 0812/0912 08009KT 9999 FEW018 SCT040 PROB30 TEMPO 0817/0822 TS FEW016CB="
_METAR_TS_NO_CB = "METAR MWCR 072000Z 13008KT 9999 TS SCT016 32/25 Q1013="
_METAR_TS_WITH_CB = "METAR MWCR 072000Z 13008KT 9999 TS SCT016CB 32/25 Q1013="


def test_bare_ts_is_significant_weather_not_residual() -> None:
    assert _WX_SIGNIFICANT.fullmatch("TS")
    assert _WX_SIGNIFICANT.fullmatch("VCTS")
    decoded = decode_tac(_MWCR_TS_NO_CB, product="TAF")
    residual_texts = [r.text for r in decoded.residuals]
    assert "TS" not in residual_texts
    ts_segs = [s for s in decoded.segments if s.code == "TS"]
    assert ts_segs
    assert "thunderstorm" in ts_segs[0].explanation.lower()


def test_registry_ts_without_cb_row() -> None:
    spec = by_code("TS_WITHOUT_CB")
    assert spec.severity == "warning"
    assert "CB" in spec.message_template
    assert "weather" in spec.tags
    assert "taf" in spec.tags


def test_lint_mwcr_taf_ts_without_cb_fail() -> None:
    report = lint(_MWCR_TS_NO_CB, product="TAF")
    hits = [i for i in report.issues if i.code == "TS_WITHOUT_CB"]
    assert hits
    assert hits[0].severity == "warning"
    assert hits[0].start is not None
    assert hits[0].end is not None
    assert hits[0].end > hits[0].start


def test_lint_mwcr_taf_ts_with_cb_pass() -> None:
    report = lint(_MWCR_TS_WITH_CB, product="TAF")
    assert not any(i.code == "TS_WITHOUT_CB" for i in report.issues)


def test_lint_metar_ts_cb_permutations() -> None:
    fail = lint(_METAR_TS_NO_CB, product="METAR")
    assert any(i.code == "TS_WITHOUT_CB" for i in fail.issues)
    ok = lint(_METAR_TS_WITH_CB, product="METAR")
    assert not any(i.code == "TS_WITHOUT_CB" for i in ok.issues)


def test_vcts_does_not_require_station_cb() -> None:
    report = lint(
        "METAR MWCR 072000Z 13008KT 9999 VCTS SCT016 32/25 Q1013=",
        product="METAR",
    )
    assert not any(i.code == "TS_WITHOUT_CB" for i in report.issues)


def test_ts_with_vv_or_auto_solidus_cloud_skips_cb_warning() -> None:
    """VV*** and AUTO FEW/// stand in for CB accompaniment (WMO-No. 782)."""
    from tac_validate.product_rules_pkg.wmo782.weather import (
        _segment_has_cb_accompaniment,
        _taf_forecast_segments,
    )

    vv = lint(
        "METAR MWCR 072000Z 13008KT 9999 TS VV003 32/25 Q1013=",
        product="METAR",
    )
    assert not any(i.code == "TS_WITHOUT_CB" for i in vv.issues)
    auto = lint(
        "METAR MWCR 072000Z AUTO 13008KT 9999 TS FEW/// 32/25 Q1013=",
        product="METAR",
    )
    assert not any(i.code == "TS_WITHOUT_CB" for i in auto.issues)
    assert _segment_has_cb_accompaniment(["VV003"], is_auto=False) is True
    assert _segment_has_cb_accompaniment(["FEW///"], is_auto=True) is True
    assert _segment_has_cb_accompaniment(["FEW010"], is_auto=False) is False
    assert _taf_forecast_segments([]) == []
