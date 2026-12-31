"""Lint profile id, station code and ``lint_with_profile``.

[Corpus: product §F15] [Corpus: tests]
"""

from __future__ import annotations

import pytest
from tac_validate import lint
from tac_validate.api import extract_station_icao, lint_with_profile
from tac_validate.profiles import PROFILE_ANNEX3, normalize_profile

_METAR = "METAR KJFK 121255Z 18008KT 10SM SCT040 22/18 A2992="
_PROB_PERIOD = "TAF CYOW 301800Z 3018/3118 27010KT P6SM SCT040 PROB30 3020/3024 3SM -SHRA BR BKN020="


@pytest.mark.parametrize("profile", ["annex3", "ANNEX3", "ICAO_2025", "icao-2025"])
def test_normalize_profile(profile: str) -> None:
    assert normalize_profile(profile) == PROFILE_ANNEX3


@pytest.mark.parametrize("profile", ["nope", "iwxxm_us"])
def test_lint_rejects_unknown_profile(profile: str) -> None:
    with pytest.raises(ValueError, match="unsupported lint profile"):
        lint(_METAR, product="METAR", profile=profile)


def test_default_profile_is_annex3() -> None:
    assert lint(_METAR, product="METAR") == lint(_METAR, product="METAR", profile=PROFILE_ANNEX3)


@pytest.mark.parametrize(
    ("tac", "product", "station"),
    [
        (_METAR, "METAR", "KJFK"),
        ("SPECI CYOW 301812Z 27010KT 3SM -RA BKN012=", "SPECI", "CYOW"),
        (_PROB_PERIOD, "TAF", "CYOW"),
        ("TAF without-station", "TAF", None),
        ("YUDD SIGMET 2 VALID 101200/101600 YUSO-", "SIGMET", None),
    ],
)
def test_extract_station_icao(tac: str, product: str, station: str | None) -> None:
    assert extract_station_icao(tac, product) == station


def test_lint_with_profile_keeps_parse_gate_outside_product_catalog() -> None:
    empty = lint_with_profile("", product="METAR", profile="annex3")
    assert any(i.code == "EMPTY_TAC" and i.severity == "error" for i in empty.issues)
    malformed = lint_with_profile(
        "QQUS31 KZNY 121200\nMETAR KJFK 121151Z 18008KT 10SM FEW250 22/14 A3012=\n",
        product="METAR",
        profile="annex3",
    )
    assert any(i.code == "INVALID_AHL" and i.severity == "error" for i in malformed.issues)


def test_lint_with_profile_can_skip_policy_apply() -> None:
    report = lint_with_profile(_PROB_PERIOD, product="TAF", profile="annex3", apply_policy=False)
    assert "PROB_PERIOD_WITHOUT_TEMPO" not in {i.code for i in report.issues}
    assert any(i.code == "PROB_PRESENT" for i in report.issues)
