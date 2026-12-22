"""TC-VAL-STRICT-021: no METAR or SPECI text is dropped in silence.

Each value reaches the IWXXM, or one ``TAC_TEXT_LEFT_OUT`` warning quotes it with its place.

Spec: docs/test-plan.csv TC-VAL-STRICT-021.
[Corpus: product §F15] [Corpus: product §F20] [Corpus: domain] [Corpus: tests]
"""

from __future__ import annotations

import re
import sys
from pathlib import Path
from typing import Any

import pytest
from lxml import etree
from tac2iwxxm.weather_codes import RECENT_WEATHER_CODES

from tac2iwxxm import ConvertResult, convert

sys.path.insert(0, str(Path(__file__).parent / "fixtures"))

from advisory_line_helpers import NIL, REPO_ROOT, validation_errors, xpath_text
from left_out_text_helpers import left_out, reports_of_each_shape, silent_numbers

OBS = "//iwxxm:MeteorologicalAerodromeObservation"
TREND = "//iwxxm:trendForecast"
NOT_OBSERVED = f"{NIL}notObservable"
REST = "10/05 Q1010"


def _run(groups: str, *, header: str = "METAR YUDO 160600Z", **options: Any) -> tuple[ConvertResult, Any, str]:
    tac = f"{header} {groups}="
    result = convert(tac, product=header.split()[0], bulletin_date="2026-10-31", **options)
    assert result.ok, result.issues
    assert result.xml
    assert "translationFailedTAC=" not in result.xml
    if options.get("profile", "annex3") == "annex3":
        assert not validation_errors(result.xml)
    return result, etree.fromstring(result.xml.encode()), tac


@pytest.mark.parametrize(
    ("groups", "path", "expected"),
    [
        # wind
        ("240P99KT 9999 NSC", "//iwxxm:meanWindSpeedOperator/text()", ["ABOVE"]),
        ("24090GP99KT 9999 NSC", "//iwxxm:windGustSpeedOperator/text()", ["ABOVE"]),
        ("/////KT 9999 NSC", "//iwxxm:surfaceWind/@nilReason", [NOT_OBSERVED]),
        ("///10KT 9999 NSC", "//iwxxm:meanWindDirection/@nilReason", [NOT_OBSERVED]),
        ("240//KT 9999 NSC", "//iwxxm:meanWindSpeed/@nilReason", [NOT_OBSERVED]),
        ("24010KT 210V270 9999 NSC", "//iwxxm:extremeClockwiseWindDirection/text()", ["270"]),
        # visibility
        ("24010KT M1/4SM NSC", "//iwxxm:prevailingVisibilityOperator/text()", ["BELOW"]),
        ("24010KT 3000 1200NE NSC", "//iwxxm:minimumVisibilityDirection/text()", ["45"]),
        # visual range
        (
            "24010KT 2000 R10/0400U R12L/P1500N NSC",
            "//iwxxm:rvr//*[local-name()='designator']/text()",
            ["10", "12L"],
        ),
        ("24010KT 2000 R10/0400U R12L/P1500N NSC", "//iwxxm:meanRVR/text()", ["400", "1500"]),
        ("24010KT 2000 R10//// NSC", "//iwxxm:meanRVR/@nilReason", [NOT_OBSERVED]),
        ("24010KT 2000 R10/0800N NSC", "//iwxxm:minimumVisibility", []),
        # cloud
        ("24010KT 9999 VV002", f"{OBS}//iwxxm:verticalVisibility/text()", ["200"]),
        ("24010KT 9999 VV///", f"{OBS}//iwxxm:verticalVisibility/@nilReason", [NOT_OBSERVED]),
        ("24010KT 9999 ///015", f"{OBS}//iwxxm:amount/@nilReason", [NOT_OBSERVED]),
        ("24010KT 9999 //////CB", f"{OBS}//iwxxm:base/@nilReason", [NOT_OBSERVED]),
        ("24010KT 9999 BKN015///", f"{OBS}//iwxxm:cloudType/@nilReason", [NOT_OBSERVED]),
        ("24010KT 9999 SKC", f"{OBS}//iwxxm:base/@nilReason", [f"{NIL}inapplicable"]),
        ("24010KT 9999 CLR", f"{OBS}//iwxxm:base/@nilReason", [f"{NIL}inapplicable"]),
    ],
)
def test_tc_val_strict_021_value_reaches_the_iwxxm(groups: str, path: str, expected: list[str]) -> None:
    result, root, tac = _run(f"{groups} {REST}")
    assert xpath_text(root, path) == expected
    assert left_out(result, tac) == []


@pytest.mark.parametrize(
    ("groups", "path", "expected"),
    [
        ("28/// Q1010", "//iwxxm:airTemperature/text()", ["28.0"]),
        ("28/// Q1010", "//iwxxm:dewpointTemperature/@nilReason", [NOT_OBSERVED]),
        ("///M02 Q1010", "//iwxxm:airTemperature/@nilReason", [NOT_OBSERVED]),
        ("///M02 Q1010", "//iwxxm:dewpointTemperature/text()", ["-2.0"]),
        ("28/ Q1010", "//iwxxm:dewpointTemperature/@nilReason", [f"{NIL}missing"]),
        (
            f"{REST} RETS RERA",
            "//iwxxm:recentWeather/@*[local-name()='href']",
            [f"http://codes.wmo.int/306/4678/{c}" for c in ("TS", "RA")],
        ),
        (f"{REST} RE//", "//iwxxm:recentWeather/@nilReason", [NOT_OBSERVED]),
        (f"{REST} WS R10", "//iwxxm:windShear//*[local-name()='designator']/text()", ["10"]),
        (f"{REST} WS RWY10L WS R28", "//iwxxm:windShear//*[local-name()='designator']/text()", ["10L", "28"]),
        (f"{REST} WS ALL RWY", "//iwxxm:AerodromeWindShear/@allRunways", ["true"]),
        (f"{REST} WM01/S3", "//iwxxm:seaSurfaceTemperature/text()", ["-1.0"]),
        (
            f"{REST} W15/S3",
            "//iwxxm:seaState/@*[local-name()='href']",
            ["http://codes.wmo.int/bufr4/codeflag/0-22-061/3"],
        ),
        (f"{REST} W15/S/", "//iwxxm:seaState/@nilReason", [NOT_OBSERVED]),
        (f"{REST} W///H12", "//iwxxm:seaSurfaceTemperature/@nilReason", [NOT_OBSERVED]),
        (f"{REST} W///H12", "//iwxxm:significantWaveHeight/text()", ["1.2"]),
        (f"{REST} W15/H///", "//iwxxm:significantWaveHeight/@nilReason", [NOT_OBSERVED]),
    ],
)
def test_tc_val_strict_021_value_after_the_cloud_reaches_the_iwxxm(groups: str, path: str, expected: list[str]) -> None:
    result, root, tac = _run(f"24010KT 9999 FEW010 {groups}")
    assert xpath_text(root, path) == expected
    assert left_out(result, tac) == []


@pytest.mark.parametrize(
    ("trend", "path", "expected"),
    [
        ("BECMG 25015G25KT", "//iwxxm:meanWindSpeed/text()", ["15"]),
        ("BECMG 25015G25KT", "//iwxxm:windGustSpeed/text()", ["25"]),
        ("BECMG 250P99KT", "//iwxxm:meanWindSpeedOperator/text()", ["ABOVE"]),
        ("TEMPO BKN014 FEW015CB", "//iwxxm:base/text()", ["1400", "1500"]),
        ("TEMPO VV003", "//iwxxm:verticalVisibility/text()", ["300"]),
        ("TEMPO 5SM", "//iwxxm:prevailingVisibility/text()", ["8047"]),
        ("TEMPO M1/4SM", "//iwxxm:prevailingVisibilityOperator/text()", ["BELOW"]),
        ("BECMG NCD", "//iwxxm:cloud/@nilReason", [f"{NIL}notDetectedByAutoSystem"]),
        ("BECMG FM0630 TL0730 3000", "//iwxxm:timeIndicator/text()", ["FROM_UNTIL"]),
        ("BECMG FM0630 TL0730 3000", "//gml:beginPosition/text()", ["2026-10-16T06:30:00Z"]),
        ("BECMG TL0030 3000", "//gml:endPosition/text()", ["2026-10-17T00:30:00Z"]),
        ("BECMG AT0700 CAVOK", "//@cloudAndVisibilityOK", ["true"]),
    ],
)
def test_tc_val_strict_021_trend_value_reaches_the_iwxxm(trend: str, path: str, expected: list[str]) -> None:
    result, root, tac = _run(f"24010KT 9999 FEW010 {REST} {trend}")
    assert xpath_text(root, f"{TREND}{path}") == expected
    assert left_out(result, tac) == []


def test_tc_val_strict_021_a_trend_after_midnight_is_in_the_next_month() -> None:
    _, root, _ = _run(f"24010KT CAVOK {REST} BECMG AT0100 3000", header="SPECI YUDO 312350Z")
    assert xpath_text(root, f"{TREND}//gml:timePosition/text()") == ["2026-11-01T01:00:00Z"]


@pytest.mark.parametrize(
    ("groups", "expected"),
    [
        ("VBR02KT 9999 FEW010 10/05 Q1010", ["VBR02KT"]),
        ("24010KT 10MILES FEW010 10/05 Q1010", ["10MILES"]),
        ("24010KT 9999 SC010 10/05 Q1010", ["SC010"]),
        ("24010KT 9999 FEW010 10/05 Q10", ["Q10"]),
        ("24010KT 9000NDV FEW010 10/05 Q1010", ["NDV"]),
        ("24010KT 3000 RA BR FG DZ FEW010 10/05 Q1010", ["DZ"]),
        ("24010KT 3000 -GR FEW010 10/05 Q1010", ["-GR"]),
        ("24010KT 9999 FEW010 SCT020 SCT030 BKN040 OVC050 10/05 Q1010", ["OVC050"]),
        ("24010KT 9999 NSC FEW010 10/05 Q1010", ["FEW010"]),
        ("24010KT CAVOK FEW010 10/05 Q1010", ["FEW010"]),
        ("24010KT 2000 R10/0400V0600U NSC 10/05 Q1010", ["R10/0400V0600U"]),
        ("24010KT 9999 NSC 10/05 Q1010 REFOO RERA RETS RESN REDZ", ["REFOO", "REDZ"]),
        ("24010KT 9999 NSC 10/05 A2992 Q1010", ["A2992"]),
        ("24010KT 9999 NSC 10/05 Q1010 R10/290045", ["R10/290045"]),
        ("24010KT 9999 NSC 10/05 Q1010 R88/CLRD70", ["R88/CLRD70"]),
        ("24010KT 9999 NSC 10/05 Q1010 R/SNOCLO", ["R/SNOCLO"]),
        ("24010KT 9999 NSC 10/05 Q1010 NOSIG 4000", ["4000"]),
        ("24010KT 9999 NSC 10/05 Q1010 TEMPO VRB05KT 3000", ["VRB05KT"]),
        ("24010KT 9999 NSC 10/05 Q1010 BECMG CAVOK FEW010", ["FEW010"]),
        ("24010KT 9999 NSC 10/05 Q1010 INTER 4000 PROB30 TSRA", ["INTER 4000", "PROB30 TSRA"]),
        ("24010KT 9999 NSC 10/05 Q1010 BECMG AT0700 AT0800 3000", ["AT0800"]),
        ("NIL 24010KT", ["24010KT"]),
        ("NIL TEMPO 3000", ["TEMPO 3000"]),
    ],
)
def test_tc_val_strict_021_other_text_is_quoted(groups: str, expected: list[str]) -> None:
    result, _, tac = _run(groups)
    assert left_out(result, tac) == expected


@pytest.mark.parametrize(
    ("groups", "code"),
    [
        ("VBR02KT 9999 FEW010 10/05 Q1010", "MISSING_WIND"),
        ("24010KT 9999 FEW010 10/ Q1010", "MISSING_TEMP_DEWPOINT"),
    ],
)
def test_tc_val_strict_021_a_preview_with_a_bad_group_is_not_ok(groups: str, code: str) -> None:
    preview = convert(f"METAR YUDO 160600Z {groups}=", product="METAR", preview=True)
    assert preview.ok is False
    assert code in {issue.code for issue in preview.issues if issue.severity == "error"}


@pytest.mark.parametrize("profile", ["annex3", "iwxxm_us"])
def test_tc_val_strict_021_a_station_with_digits_has_no_icao_indicator(profile: str) -> None:
    _, root, _ = _run(f"24010KT 9999 FEW010 {REST}", header="METAR K05U 160600Z", profile=profile)
    assert xpath_text(root, "//aixm:AirportHeliportTimeSlice/aixm:designator/text()") == ["K05U"]
    assert xpath_text(root, "//aixm:locationIndicatorICAO") == []


def test_tc_val_strict_021_a_second_report_is_quoted_and_not_mixed_in() -> None:
    second = "METAR LFPG 160600Z 30020KT 0400 FG VV001 02/02 Q0990"
    result, root, tac = _run(f"24010KT 9999 FEW010 {REST}= {second}")
    assert left_out(result, tac) == [second]
    assert xpath_text(root, "//iwxxm:meanWindSpeed/text()") == ["10.0"]
    assert xpath_text(root, "//iwxxm:qnh/text()") == ["1010"]


def test_tc_val_strict_021_remarks_do_not_change_the_observation() -> None:
    """The remarks give one ``REMARKS_EXCLUDED`` note, and no second warning."""
    result, root, tac = _run(f"24010KT 9999 FEW010 {REST} RMK NIL AUTO 0400 FG VV001 WS R10 TEMPO 3000")
    assert left_out(result, tac) == []
    assert [issue.code for issue in result.issues] == ["REMARKS_EXCLUDED"]
    assert xpath_text(root, "/*/@automatedStation") == ["false"]
    assert xpath_text(root, "//iwxxm:prevailingVisibility/text()") == ["10000"]
    assert xpath_text(root, f"{OBS}//iwxxm:verticalVisibility | //iwxxm:windShear | {TREND}") == []


@pytest.mark.parametrize("product", ["METAR", "TAF", "SIGMET"])
def test_tc_val_strict_021_a_quotation_mark_stays_in_the_untranslated_text(product: str) -> None:
    """The failed text is in an attribute, so its quotation marks need an escape."""
    tac = f'{product} YUDO "NOT A <REPORT>" & MORE'
    result = convert(tac, product=product, translation_centre_name='THE "A" CENTRE')
    assert result.xml
    root = etree.fromstring(result.xml.encode())
    assert root.get("translationFailedTAC") == tac
    assert root.get("translationCentreName") == 'THE "A" CENTRE'


def test_tc_val_strict_021_lwis_quotes_what_the_limited_report_cannot_hold() -> None:
    tac = "LWIS CYXX 160600Z AUTO 24010KT 9999 10/05 A2992 NOSIG="
    assert left_out(convert(tac, product="METAR", profile="ca_eccc"), tac) == ["NOSIG", "9999"]


def test_tc_val_strict_021_us_profile_keeps_both_ends_of_every_visual_range() -> None:
    groups = f"24010KT 1/2SM R04/1000V2000FT R10/1200V2400FT FG VV002 {REST}"
    result, root, tac = _run(groups, profile="iwxxm_us")
    assert left_out(result, tac) == []
    ends = [node.text for node in root.iter() if etree.QName(node).localname in {"minimumRVR", "maximumRVR"}]
    assert ends == ["305", "610", "366", "732"]


def test_tc_val_strict_021_recent_weather_list_is_the_wmo_list() -> None:
    rule = REPO_ROOT / "vendor/schemas/iwxxm/2025-2/IWXXM/rule/codes.wmo.int-49-2-AerodromeRecentWeather.rdf"
    root = etree.parse(str(rule)).getroot()
    codes = {
        about.rsplit("/", 1)[1]
        for concept in root.iter("{http://www.w3.org/2004/02/skos/core#}Concept")
        if any(str(value).endswith("iwxxm/2025-2") for node in concept for value in node.attrib.values())
        for about in concept.attrib.values()
        if "4678/" in str(about)
    }
    assert codes == RECENT_WEATHER_CODES


REPORTS = reports_of_each_shape(lambda text: re.match(r"(?:[A-Z]{4}\d\d [A-Z]{4} \d{6}\s+)?(?:METAR|SPECI)\b", text))


def test_tc_val_strict_021_the_test_data_is_found() -> None:
    assert len(REPORTS) > 50


@pytest.mark.parametrize("source", REPORTS)
def test_tc_val_strict_021_every_number_counts(source: str) -> None:
    """Change one digit of each number: the IWXXM or a warning must change too."""
    tac = REPORTS[source]
    product = "SPECI" if "SPECI" in tac else "METAR"
    xml = convert(tac, product=product).xml or ""
    if "translationFailedTAC=" in xml or not xml:
        pytest.skip("the whole TAC is kept, or an error names the fault")
    if "06-31T" not in xml:
        assert not validation_errors(xml)
    # One note covers the remarks, whatever they say. ``10SM`` and more is "10 km or more".
    tac = re.split(r"\bRMKS?\b", tac)[0].replace("10SM", "5SM")
    header = re.search(r"\d{6}Z", tac)
    assert header is not None
    assert silent_numbers(tac, product=product, start=header.end()) == []
