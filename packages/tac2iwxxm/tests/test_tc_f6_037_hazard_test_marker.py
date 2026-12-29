"""TC-F6-037 — ``TEST`` and ``EXER`` after the region name of a SIGMET or AIRMET (#1851).

ICAO puts the marker straight after the FIR, FIR/UIR or CTA name, and the message may end there.

[Corpus: product §F6] [Corpus: tests §TC-F6-037] [Corpus: domain]
"""

from __future__ import annotations

import re

import pytest
from iwxxm_validate import validate_iwxxm

from tac2iwxxm import ConvertResult, convert

HEAD = {
    "SIGMET": "TTZP SIGMET 2 VALID 241200/241600 TTPP-\nTTZP PIARCO FIR ",
    "AIRMET": "TTZP AIRMET 2 VALID 241200/241600 TTPP-\nTTZP PIARCO FIR ",
}
AREA = "OBS AT 1150Z WI N1200 W06000 - N1400 W05800 - N1200 W05600 - N1000 W05800 - N1200 W06000"
BODY = {
    "SIGMET": f"EMBD TS {AREA} TOP FL450 MOV W 10KT NC=",
    "AIRMET": f"MOD TURB {AREA} FL250/350 MOV W 10KT NC=",
}
PRODUCTS = ["SIGMET", "AIRMET"]
SENTENCE = "THIS IS A TEST {product}, PLEASE DISREGARD"


def _convert(tac: str, product: str, profile: str = "annex3", version: str = "2025-2") -> ConvertResult:
    """Convert, and make sure that the document obeys the schema and the Schematron rules."""
    result = convert(tac, product=product, profile=profile, iwxxm_version=version, bulletin_date="2026-12-24")
    assert result.ok is True, result.issues
    report = validate_iwxxm(str(result.xml), iwxxm_version=version, profile=profile, product=product)
    assert [issue.message for issue in report.issues if issue.severity == "error"] == []
    return result


def _usage(result: ConvertResult) -> dict[str, str]:
    return dict(re.findall(r'permissibleUsage(\w*)="([^"]*)"', str(result.xml)))


def _codes(result: ConvertResult) -> set[str]:
    return {issue.code for issue in result.issues}


@pytest.mark.parametrize("product", PRODUCTS)
@pytest.mark.parametrize(
    ("marker", "reason", "note"),
    [
        ("TEST", "TEST", "Test bulletin"),
        ("EXER", "EXERCISE", "Exercise bulletin"),
        ("EXERCISE", "EXERCISE", "Exercise bulletin"),
        (SENTENCE, "TEST", SENTENCE),
        (f"TEST {SENTENCE}", "TEST", f"TEST {SENTENCE}"),
        ("THIS IS AN EXERCISE", "EXERCISE", "THIS IS AN EXERCISE"),
    ],
)
def test_tc_f6_037_marker_with_no_weather_is_a_short_report(product: str, marker: str, reason: str, note: str) -> None:
    """A message that ends at the marker is a translated report, not a failed one."""
    result = _convert(f"{HEAD[product]}{marker.format(product=product)}=", product)
    assert _usage(result) == {
        "": "NON-OPERATIONAL",
        "Reason": reason,
        "Supplementary": note.format(product=product),
    }
    # The decoded view has no meaning for each word of the sentence. That is not a loss from the IWXXM.
    assert _codes(result) <= ({"PARTIAL_DECODE"} if "{product}" in note else set())
    xml = str(result.xml)
    assert "translationFailedTAC" not in xml
    assert "<iwxxm:phenomenon" not in xml
    assert "<iwxxm:analysis" not in xml
    assert "2026-12-24T12:00:00Z" in xml
    assert "2026-12-24T16:00:00Z" in xml
    assert "PIARCO FIR" in xml


@pytest.mark.parametrize("product", PRODUCTS)
@pytest.mark.parametrize(("marker", "reason"), [("TEST", "TEST"), ("EXER", "EXERCISE")])
def test_tc_f6_037_marker_before_the_weather_changes_only_the_usage(product: str, marker: str, reason: str) -> None:
    """The weather after the marker is written as it is in an ordinary report."""
    marked = _convert(f"{HEAD[product]}{marker} {BODY[product]}", product)
    ordinary = _convert(HEAD[product] + BODY[product], product)
    assert _usage(marked)[""] == "NON-OPERATIONAL"
    assert _usage(marked)["Reason"] == reason
    assert _usage(ordinary) == {"": "OPERATIONAL"}
    assert _codes(marked) == _codes(ordinary)

    def _weather(result: ConvertResult) -> str:
        body = str(result.xml).split("<iwxxm:phenomenon", 1)[1]
        return re.sub(r"uuid\.[0-9a-f-]+", "id", body)

    assert _weather(marked) == _weather(ordinary)


@pytest.mark.parametrize("region", ["PIARCO FIR", "SHANLON FIR/UIR", "OAKLAND OCEANIC CTA", "SAN JUAN CTA/FIR"])
@pytest.mark.parametrize("product", PRODUCTS)
def test_tc_f6_037_marker_after_each_kind_of_region_name(product: str, region: str) -> None:
    """The marker is read after a FIR, a FIR/UIR and a CTA, also on the next line."""
    tac = f"{HEAD[product].replace('PIARCO FIR ', region)}\nTEST="
    result = _convert(tac, product)
    assert _usage(result)["Reason"] == "TEST"
    assert "translationFailedTAC" not in str(result.xml)


@pytest.mark.parametrize("product", PRODUCTS)
def test_tc_f6_037_test_cancellation_is_non_operational(product: str) -> None:
    """A test can cancel a test."""
    result = _convert(f"{HEAD[product]}TEST CNL {product} 1 241000/241400=", product)
    assert _usage(result)["Reason"] == "TEST"
    assert 'isCancelReport="true"' in str(result.xml)


@pytest.mark.parametrize(
    ("heading", "root"),
    [("WSTD31 TTPP 241145", "SIGMET"), ("WVTD31 TTPP 241145", "VolcanicAshSIGMET"), ("WCTD31 TTPP 241145", "SIGMET")],
)
def test_tc_f6_037_heading_picks_the_kind_of_an_empty_test_sigmet(heading: str, root: str) -> None:
    """The heading says that this is an ash SIGMET. The cyclone rules leave no room for a test with no cyclone."""
    result = _convert(f"{heading}\n{HEAD['SIGMET']}TEST=\n", "SIGMET")
    assert f"<iwxxm:{root} " in str(result.xml)
    assert _usage(result)["Reason"] == "TEST"


@pytest.mark.parametrize("product", PRODUCTS)
@pytest.mark.parametrize(("profile", "version"), [("iwxxm_us", "2025-2"), ("ca_eccc", "3.0.0")])
def test_tc_f6_037_marker_in_the_national_profiles(product: str, profile: str, version: str) -> None:
    """The national profiles write the same short report."""
    result = _convert(f"{HEAD[product]}TEST=", product, profile, version)
    assert _usage(result)["Reason"] == "TEST"
    assert "translationFailedTAC" not in str(result.xml)


@pytest.mark.parametrize("product", PRODUCTS)
@pytest.mark.parametrize("text", ["VA TEST ", "RMK TEST ", "ENTIRE FIR TEST "])
def test_tc_f6_037_test_in_another_place_stays_operational(product: str, text: str) -> None:
    """Only the place after the region name makes TEST a marker."""
    result = _convert(HEAD[product] + BODY[product].replace(" MOV", f" {text}MOV"), product)
    assert _usage(result) == {"": "OPERATIONAL"}
    assert "TAC_TEXT_LEFT_OUT" in _codes(result)


@pytest.mark.parametrize("product", PRODUCTS)
@pytest.mark.parametrize(("marker", "reason"), [("TEST", "TEST"), ("EXER", "EXERCISE")])
def test_tc_f6_037_unreadable_text_after_the_marker_keeps_the_usage(product: str, marker: str, reason: str) -> None:
    """A marked report that cannot be translated is still not operational."""
    result = _convert(f"{HEAD[product]}{marker} QQQQ=", product)
    assert _codes(result) == {"TRANSLATION_FAILED"}
    assert "translationFailedTAC" in str(result.xml)
    assert _usage(result)[""] == "NON-OPERATIONAL"
    assert _usage(result)["Reason"] == reason


@pytest.mark.parametrize("product", PRODUCTS)
def test_tc_f6_037_no_marker_and_no_weather_is_still_a_failure(product: str) -> None:
    """Only a marker lets a report end at the region name."""
    result = _convert(f"{HEAD[product].strip()}=", product)
    assert _codes(result) == {"TRANSLATION_FAILED"}
    assert _usage(result) == {"": "OPERATIONAL"}


def test_tc_f6_037_exercise_at_the_end_is_not_named_as_left_out() -> None:
    """EXERCISE is written as the reason, wherever it is in the report."""
    result = _convert(HEAD["SIGMET"] + BODY["SIGMET"].replace("=", " EXERCISE="), "SIGMET")
    assert _usage(result)["Reason"] == "EXERCISE"
    assert result.issues == []


@pytest.mark.parametrize("end", ["=", ""])
@pytest.mark.parametrize("product", PRODUCTS)
def test_tc_f6_037_marker_of_a_second_report_does_not_count(product: str, end: str) -> None:
    """A real report stays operational when a test follows it in the same text."""
    first = HEAD[product] + BODY[product].replace("=", end)
    result = _convert(f"{first}\n{HEAD[product].replace(' 2 VALID', ' 3 VALID')}TEST=", product)
    assert _usage(result) == {"": "OPERATIONAL"}
