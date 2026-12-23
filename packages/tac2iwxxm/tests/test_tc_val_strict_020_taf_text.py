"""TC-VAL-STRICT-020: no TAF text is dropped in silence.

Each value reaches the IWXXM, or one ``TAC_TEXT_LEFT_OUT`` warning quotes it with its place.

Spec: docs/test-plan.csv TC-VAL-STRICT-020.
[Corpus: product §F20] [Corpus: domain] [Corpus: tests]
"""

from __future__ import annotations

import re
import sys
from pathlib import Path
from typing import Any

import pytest
from lxml import etree
from tac2iwxxm.weather_codes import PRESENT_WEATHER_CODES

from tac2iwxxm import ConvertResult, convert

sys.path.insert(0, str(Path(__file__).parent / "fixtures"))

from advisory_line_helpers import NIL, NS, REPO_ROOT, validation_errors, xpath_text
from left_out_text_helpers import left_out, reports_of_each_shape, silent_numbers

BASE = "//iwxxm:baseForecast"
CHANGE = "//iwxxm:changeForecast"


def _run(groups: str, *, header: str = "TAF YUDO 160000Z 1606/1624", **options: Any) -> tuple[ConvertResult, Any, str]:
    tac = f"{header} {groups}="
    result = convert(tac, product="TAF", **options)
    assert result.ok, result.issues
    assert result.xml
    if options.get("profile", "annex3") == "annex3":
        assert not validation_errors(result.xml)
    return result, etree.fromstring(result.xml.encode()), tac


@pytest.mark.parametrize(
    ("groups", "path", "expected"),
    [
        ("13005MPS 9000 BKN020 PROB30 1610/1612 2000 TSRA", f"{CHANGE}//@changeIndicator", ["PROBABILITY_30"]),
        ("13005MPS 9000 BKN020 PROB40 1610/1612 2000 TSRA", f"{CHANGE}//iwxxm:prevailingVisibility/text()", ["2000"]),
        (
            "13005MPS 9000 BKN020 BECMG 1610/1612 NSW",
            f"{CHANGE}//iwxxm:weather/@nilReason",
            [f"{NIL}nothingOfOperationalSignificance"],
        ),
        ("13005MPS CAVOK TEMPO 1610/1612 24010KT CAVOK", f"{CHANGE}//iwxxm:meanWindDirection/text()", ["240"]),
        ("240P99KT 9000 BKN020", f"{BASE}//iwxxm:meanWindSpeedOperator/text()", ["ABOVE"]),
        ("24050GP99KT 9000 BKN020", f"{BASE}//iwxxm:windGustSpeedOperator/text()", ["ABOVE"]),
        ("24050G70KT 9000 BKN020", f"{BASE}//iwxxm:windGustSpeedOperator/text()", []),
        ("24010KT 9000 BKN///", f"{BASE}//iwxxm:base/@nilReason", [f"{NIL}notObservable"]),
        ("24010KT 9000", f"{BASE}//iwxxm:cloud/@nilReason", [f"{NIL}missing"]),
        ("9000 BKN020", f"{BASE}//iwxxm:surfaceWind/@nilReason", [f"{NIL}missing"]),
    ],
)
def test_tc_val_strict_020_value_reaches_the_iwxxm(groups: str, path: str, expected: list[str]) -> None:
    result, root, tac = _run(groups)
    assert xpath_text(root, path) == expected
    assert left_out(result, tac) == []


@pytest.mark.parametrize(
    ("groups", "expected"),
    [
        ("TX25/1612Z TNM02/1605Z", ["25", "-2"]),
        ("TN10/1605Z TX25/1612Z TX27/1615Z TN09/1623Z", ["25", "10", "27", "9"]),
        ("TX25/1612Z TN10/1605Z TN09/1623Z", ["25", "10", "25", "9"]),
        ("BECMG 1610/1612 9999 TX25/1612Z TN10/1605Z", ["25", "10"]),
    ],
)
def test_tc_val_strict_020_temperatures_are_in_the_base_forecast(groups: str, expected: list[str]) -> None:
    result, root, tac = _run(f"13005MPS 9000 BKN020 {groups}")
    assert xpath_text(root, f"{BASE}//iwxxm:temperature//*[@uom='Cel']/text()") == expected
    assert left_out(result, tac) == []


@pytest.mark.parametrize(
    ("groups", "expected"),
    [
        ("13005MPS 9000 BKN020 TX25/1612Z", ["TX25/1612Z"]),
        ("13005MPS 9000 BKN020 PROB40 FM161200 24010KT 9999 NSC", ["PROB40"]),
        ("13005MPS 9000 WS015/24045KT BKN020", ["WS015/24045KT"]),
        ("13005MPS 9000 BKN020 FM161200 24010KT 9999 WS015/24045KT NSC", ["WS015/24045KT"]),
        ("13005MPS 9000 BKN020 A2992 510003 620304", ["510003 620304", "A2992"]),
        ("13005MPS 9000 IC BKN020", ["IC"]),
        ("13005MPS 9000 +TSRAGR -SN BR FG BKN020", ["FG"]),
        ("13005MPS 9000 -BR BKN020", ["-BR"]),
        ("13005MPS 9000 FEW010 SCT011 SCT012 SCT013 BKN014CB", ["BKN014CB"]),
        ("13005MPS 9000 VV001 OVC001", ["OVC001"]),
        ("13005MPS CAVOK SCT010", ["SCT010"]),
        ("13005MPS 9000 BKN020 TEMPO 1610/1612 24010KT 25010KT 1614/1616", ["25010KT 1614/1616"]),
        ("13005MPS 9000 BKN020 RMK NXT FCST BY 162100Z", ["RMK NXT FCST BY 162100Z"]),
        (
            "13005MPS 9000 BKN020= TAF YUDD 160000Z 1606/1624 24010KT CAVOK",
            ["TAF YUDD 160000Z 1606/1624 24010KT CAVOK"],
        ),
        ("13005MPS 9000 BKN020 TAF YUDD 160000Z 1606/1624 24010KT CAVOK", ["TAF YUDD 160000Z 1606/1624 24010KT CAVOK"]),
        ("CNL 13005MPS", ["13005MPS"]),
        ("NIL 13005MPS", ["13005MPS", "1606/1624"]),
    ],
)
def test_tc_val_strict_020_other_text_is_quoted(groups: str, expected: list[str]) -> None:
    result, _, tac = _run(groups)
    assert left_out(result, tac) == expected


def test_tc_val_strict_020_remark_does_not_change_the_forecast() -> None:
    """``NIL`` and an ``FM`` in a remark are not the forecast."""
    result, root, tac = _run("13005MPS 9000 BKN020 RMK NIL FM161200 9999")
    assert xpath_text(root, f"{BASE}//iwxxm:prevailingVisibility/text()") == ["9000"]
    assert root.xpath(CHANGE, namespaces=NS) == []
    assert left_out(result, tac) == ["RMK NIL FM161200 9999"]


def test_tc_val_strict_020_nil_with_no_period() -> None:
    result, root, tac = _run("NIL", header="TAF YUDO 160000Z")
    assert xpath_text(root, f"{BASE}/@nilReason") == [f"{NIL}missing"]
    assert left_out(result, tac) == []


def test_tc_val_strict_020_national_groups_are_written_by_their_profile() -> None:
    groups = "13005KT P6SM WS015/24045KT IC BKN020 A2992"
    _, _, tac = _run(groups)
    canada, _, _ = _run(groups, profile="ca_eccc")
    assert left_out(canada, tac) == ["A2992"]
    states, _, _ = _run(groups, profile="iwxxm_us")
    assert left_out(states, tac) == ["WS015/24045KT", "IC"]


def test_tc_val_strict_020_change_in_the_next_month() -> None:
    _, root, _ = _run(
        "13005MPS 9000 BKN020 BECMG 3120/3122 9999 FM010300 24010KT 9999 NSC TX25/3118Z TN10/0105Z",
        header="TAF YUDO 311100Z 3112/0112",
        bulletin_date="2026-10-31",
    )
    assert xpath_text(root, f"{CHANGE}//gml:beginPosition/text()") == ["2026-10-31T20:00:00Z", "2026-11-01T03:00:00Z"]
    assert xpath_text(root, f"{BASE}//iwxxm:temperature//gml:timePosition/text()") == [
        "2026-10-31T18:00:00Z",
        "2026-11-01T05:00:00Z",
    ]


def test_tc_val_strict_020_weather_codes_are_those_of_the_wmo_list() -> None:
    rules = REPO_ROOT / "vendor/schemas/iwxxm/2025-2/IWXXM/rule"
    root = etree.parse(rules / "codes.wmo.int-49-2-AerodromePresentOrForecastWeather.rdf").getroot()
    names = {
        "skos": "http://www.w3.org/2004/02/skos/core#",
        "owl": "http://www.w3.org/2002/07/owl#",
        "rdf": "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
    }
    current = "//skos:Concept[owl:versionInfo/@rdf:resource='http://icao.int/iwxxm/2025-2']/@rdf:about"
    assert {str(uri).rsplit("/", 1)[1] for uri in root.xpath(current, namespaces=names)} == PRESENT_WEATHER_CODES


REPORTS = reports_of_each_shape(lambda text: re.match(r"(?:[A-Z]{4}\d\d [A-Z]{4} \d{6}\s+)?TAF\b", text))


def test_tc_val_strict_020_the_test_data_is_found() -> None:
    assert len(REPORTS) > 50


@pytest.mark.parametrize("source", REPORTS)
def test_tc_val_strict_020_every_number_counts(source: str) -> None:
    """Change one digit of each number: the IWXXM or a warning must change too."""
    tac = REPORTS[source]
    xml = convert(tac, product="TAF").xml or ""
    if "translationFailedTAC=" in xml or not xml:
        pytest.skip("the whole TAC is kept, or an error names the fault")
    if "06-31T" not in xml:
        assert not validation_errors(xml)
    header = re.search(r"\d{6}Z(?:\s+\d{4}/\d{4})?", tac)
    assert header is not None
    assert silent_numbers(tac, product="TAF", start=header.end()) == []
