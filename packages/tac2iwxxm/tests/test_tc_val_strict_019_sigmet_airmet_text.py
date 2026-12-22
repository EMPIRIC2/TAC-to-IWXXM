"""TC-VAL-STRICT-019: no SIGMET or AIRMET text is dropped in silence.

Each value reaches the IWXXM, or one ``TAC_TEXT_LEFT_OUT`` warning quotes it with its place.

Spec: docs/test-plan.csv TC-VAL-STRICT-019.
[Corpus: product §F23] [Corpus: product §F24] [Corpus: domain] [Corpus: tests]
"""

from __future__ import annotations

import re
import sys
from pathlib import Path
from typing import Any

import pytest
import yaml
from lxml import etree

from tac2iwxxm import ConvertResult, convert

sys.path.insert(0, str(Path(__file__).parent / "fixtures"))

from advisory_line_helpers import FIXTURES, NS, REPO_ROOT, validation_errors, xpath_text

RING = "WI N4230 E02115 - N4230 E02145 - N4315 E02115 - N4230 E02115"
RING_POS = "42.5000 21.2500 42.5000 21.7500 43.2500 21.2500 42.5000 21.2500"
LATER = "WI N4330 E02115 - N4330 E02145 - N4415 E02115 - N4330 E02115"
LATER_POS = "43.5000 21.2500 43.5000 21.7500 44.2500 21.2500 43.5000 21.2500"

FORECAST = "//iwxxm:forecastPositionAnalysis"
ANALYSIS = "//iwxxm:analysis"
COND = "//iwxxm:AIRMETEvolvingCondition"


def _sigmet(body: str, *, seq: str = "2") -> str:
    return f"YUDD SIGMET {seq} VALID 101200/101600 YUSO-\nYUDD SHANLON FIR {body}="


def _airmet(body: str) -> str:
    return f"YUDD AIRMET 2 VALID 101200/101600 YUSO-\nYUDD SHANLON FIR {body}="


def _run(tac: str, profile: str = "annex3") -> tuple[ConvertResult, Any]:
    product = "AIRMET" if "AIRMET" in tac else "SIGMET"
    result = convert(tac, product=product, profile=profile)
    assert result.ok, result.issues
    assert result.xml
    return result, etree.fromstring(result.xml.encode())


def _left_out(result: ConvertResult, tac: str) -> list[str]:
    """Text named by the warnings; each one points at that text in the TAC."""
    found: list[str] = []
    for issue in result.issues:
        if issue.code != "TAC_TEXT_LEFT_OUT":
            continue
        assert issue.severity == "warning"
        quoted = re.search(r'text "(.*)" was left out', issue.message, re.DOTALL)
        assert quoted is not None
        assert issue.start is not None
        assert " ".join(tac[issue.start : issue.end].split()) == quoted.group(1)
        found.append(quoted.group(1))
    return found


def _limits(root: Any, area: str = ANALYSIS) -> list[str]:
    return [
        f"{node.tag.split('}')[1]} {node.text} {node.get('uom') or ''}".strip()
        for node in root.xpath(f"{area}//aixm:upperLimit | {area}//aixm:lowerLimit", namespaces=NS)
    ]


# --- values that the schema can hold -------------------------------------------


@pytest.mark.parametrize(
    ("text", "limits"),
    [
        ("SFC/9000FT", ["upperLimit 9000 FT", "lowerLimit GND"]),
        ("SFC/3000M", ["upperLimit 3000 M", "lowerLimit GND"]),
        ("9000/12000FT", ["upperLimit 12000 FT", "lowerLimit 9000 FT"]),
        ("4000FT/FL120", ["upperLimit 120 FL", "lowerLimit 4000 FT"]),
        ("FL180/FL240", ["upperLimit 240 FL", "lowerLimit 180 FL"]),
        ("FL250/370", ["upperLimit 370 FL", "lowerLimit 250 FL"]),
        ("BTN FL180 AND FL240", ["upperLimit 240 FL", "lowerLimit 180 FL"]),
        ("FL250", ["upperLimit 250 FL", "lowerLimit 250 FL"]),
        ("9000FT", ["upperLimit 9000 FT", "lowerLimit 9000 FT"]),
        ("TOP ABV 9000FT", ["upperLimit 9000 FT"]),
        ("TOP FL390", ["upperLimit 390 FL"]),
        ("TOP FL 450", ["upperLimit 450 FL"]),
    ],
)
def test_tc_val_strict_019_sigmet_limits(text: str, limits: list[str]) -> None:
    tac = _sigmet(f"SEV TURB OBS AT 1155Z {RING} {text} MOV E 10KT NC")
    result, root = _run(tac)
    assert _limits(root) == limits
    assert _left_out(result, tac) == []
    assert not validation_errors(str(result.xml))


@pytest.mark.parametrize("text", ["4000/120", "9000/FL120"])
def test_tc_val_strict_019_level_without_a_unit_is_named(text: str) -> None:
    tac = _sigmet(f"SEV TURB OBS {RING} {text} NC")
    result, root = _run(tac)
    assert _limits(root) == []
    assert _left_out(result, tac) == [text]


def test_tc_val_strict_019_forecast_position_is_written() -> None:
    tac = _sigmet(f"SEV TURB OBS AT 1155Z {RING} SFC/9000FT MOV E 10-15KT NC FCST AT 1600Z {LATER}")
    result, root = _run(tac)
    assert xpath_text(root, f"{ANALYSIS}//gml:posList/text()") == [RING_POS]
    assert xpath_text(root, f"{FORECAST}//gml:posList/text()") == [LATER_POS]
    assert xpath_text(root, f"{ANALYSIS}//iwxxm:phenomenonTime//gml:timePosition/text()") == ["2012-08-10T11:55:00Z"]
    assert xpath_text(root, f"{FORECAST}//gml:timePosition/text()") == ["2012-08-10T16:00:00Z"]
    assert xpath_text(root, "//@timeIndicator") == ["OBSERVATION"]
    # Rule SIGMET-7 does not allow a movement together with a forecast position.
    assert _left_out(result, tac) == ["MOV E 10-15KT"]
    assert not validation_errors(str(result.xml))


@pytest.mark.parametrize(
    ("body", "left_out"),
    [
        (f"SEV TURB OBS {RING} FL250 FCST AT 1600Z ENTIRE FIR", ["FCST AT 1600Z ENTIRE FIR"]),
        (f"SEV TURB OBS {RING} FL250 FCST AT 111600Z {LATER}", None),
        ("TC GLORIA PSN N2706 W07306 CB OBS AT 1200Z WI 250NM OF TC CENTRE TOP FL500 NC FCST AT 1600Z TC CENTRE", None),
    ],
)
def test_tc_val_strict_019_forecast_that_cannot_be_read_is_named(body: str, left_out: list[str] | None) -> None:
    tac = _sigmet(body)
    result, root = _run(tac)
    assert root.xpath(FORECAST, namespaces=NS) == []
    named = _left_out(result, tac)
    assert named == left_out if left_out else named[0].startswith(("FCST AT", "111600Z", "N4330")), named


def test_tc_val_strict_019_speed_range_keeps_the_direction() -> None:
    tac = _sigmet(f"SEV TURB OBS {RING} FL250 MOV E 10-15KT NC")
    result, root = _run(tac)
    assert xpath_text(root, "//iwxxm:directionOfMotion/text()") == ["90"]
    assert _left_out(result, tac) == ["10-15KT"]
    assert not validation_errors(str(result.xml))


@pytest.mark.parametrize(
    ("text", "degrees", "speed"),
    [("MOV W-NW 20KMH", "292.5", "20"), ("MOV N 5MPS", "0", "18"), ("MOV NNE 10KT", "22", "10")],
)
def test_tc_val_strict_019_movement(text: str, degrees: str, speed: str) -> None:
    tac = _sigmet(f"SEV TURB OBS {RING} FL250 {text} INTSF")
    result, root = _run(tac)
    got = float(xpath_text(root, "//iwxxm:directionOfMotion/text()")[0])
    assert abs(got - float(degrees)) <= 0.5
    assert xpath_text(root, "//iwxxm:speedOfMotion/text()") == [speed]
    assert xpath_text(root, "//@intensityChange") == ["INTENSIFY"]
    assert _left_out(result, tac) == []


@pytest.mark.parametrize(
    ("area", "expected"),
    [
        ("N OF N2220 AND S OF N2551 AND W OF E11532 AND E OF E11024", "22.3333 110.4000 22.3333 115.5333"),
        ("NW OF LINE N0137 E10216 - N0339 E10341 AND SE OF LINE N0424 E09913 - N0548 E10100", "1.6167 102.2667"),
        ("NW OF LINE N0137 E10216 - N0339 E10341 AND SE OF LINE N0548 E10100 - N0424 E09913", "1.6167 102.2667"),
        ("N4230 E02115 - N4230 E02145 - N4315 E02115 - N4230 E02115", RING_POS),
        ("WI 60KM OF LINE N4230 E02115 - N4230 E02145", "43.0396"),
        ("WI N50 W012 - N51 W012 - N51 W010 - N50 W012", "50.0000 -12.0000 51.0000 -12.0000"),
    ],
)
def test_tc_val_strict_019_areas(area: str, expected: str) -> None:
    tac = _sigmet(f"SEV TURB OBS {area} FL250/370 NC")
    result, root = _run(tac)
    assert expected in xpath_text(root, "//gml:posList/text()")[0]
    assert _left_out(result, tac) == []
    assert not validation_errors(str(result.xml))


@pytest.mark.parametrize(
    ("area", "left_out"),
    [
        ("N OF N50", ["N OF N50"]),
        ("N OF N50 AND W OF E010", ["N OF N50 AND W OF E010"]),
        ("N OF N2551 AND S OF N2220 AND W OF E11024 AND E OF E11532", None),
        ("NW OF LINE N0137 E10216 - N0339 E10341 AND NW OF LINE N0424 E09913 - N0548 E10100", None),
        ("SE OF LINE N0137 E10216 - N0339 E10341 AND NW OF LINE N0424 E09913 - N0548 E10100", None),
        ("SE OF LINE N0424 E09913 - N0548 E10100 AND SE OF LINE N0137 E10216 - N0339 E10341", None),
        ("LINE N0137 E10216 - N0339 E10341 AND NE OF LINE N0424 E09913 - N0548 E10100", None),
    ],
)
def test_tc_val_strict_019_area_that_cannot_be_drawn_is_named(area: str, left_out: list[str] | None) -> None:
    tac = _sigmet(f"SEV TURB OBS {area} FL250/370 NC")
    result, _ = _run(tac)
    named = _left_out(result, tac)
    assert named == left_out if left_out else named
    assert not validation_errors(str(result.xml))


@pytest.mark.parametrize(("unit", "uom"), [("NM", "[nmi_i]"), ("KM", "km")])
def test_tc_val_strict_019_circle(unit: str, uom: str) -> None:
    tac = _sigmet(f"SEV TURB OBS WI 30{unit} OF N5030 E01015 FL250/370 NC")
    result, root = _run(tac)
    assert xpath_text(root, "//gml:pos/text()") == ["50.5000 10.2500"]
    assert xpath_text(root, "//gml:radius/text()") == ["30"]
    assert xpath_text(root, "//gml:radius/@uom") == [uom]
    assert _left_out(result, tac) == []
    assert not validation_errors(str(result.xml))


def test_tc_val_strict_019_second_hazard_and_second_report_are_named() -> None:
    tac = _sigmet(f"SEV TURB SEV ICE OBS {RING} FL250 STNR MOV E 10KT NC") + " YUDD SIGMET 3 VALID 101200/101600="
    result, _ = _run(tac)
    assert _left_out(result, tac) == ["YUDD SIGMET 3 VALID 101200/101600", "SEV ICE", "MOV E 10KT"]


def test_tc_val_strict_019_next_report_after_a_missing_end_sign_stays_apart() -> None:
    first = _sigmet(f"FRQ TS OBS {RING} FL250 NC").removesuffix("=")
    tac = f"{first}\n\nWSNT01 KKCI 182248\nKZWY SIGMET ALFA 12 VALID 182248/190248 KKCI- SEV ICE OBS {LATER} FL300="
    result, root = _run(tac)
    assert xpath_text(root, "//iwxxm:phenomenon/@*")[0].endswith("/FRQ_TS")
    assert xpath_text(root, "//gml:posList/text()") == [RING_POS]
    assert len(_left_out(result, tac)) == 1


@pytest.mark.parametrize(("seq", "label"), [("A3", "A3"), ("ALFA 12", "ALFA 12"), ("02", "2")])
def test_tc_val_strict_019_sequence_keeps_its_letter(seq: str, label: str) -> None:
    result, root = _run(_sigmet(f"SEV TURB OBS {RING} FL250 NC", seq=seq))
    assert xpath_text(root, "//iwxxm:sequenceNumber/text()") == [label]
    assert not validation_errors(str(result.xml))


# --- volcanic ash and tropical cyclone -----------------------------------------


def test_tc_val_strict_019_ash_cloud_keeps_limits_movement_and_volcano() -> None:
    tac = _sigmet(
        f"VA ERUPTION SANTA MARIA PSN N1445 W09133 VA CLD OBS AT 1350Z {RING} SFC/FL130 MOV SW 5KT INTSF"
        f" AND VA CLD OBS AT 1350Z {LATER} FL200/250 STNR NC"
    )
    result, root = _run(tac)
    assert _limits(root) == ["upperLimit 130 FL", "lowerLimit GND", "upperLimit 250 FL", "lowerLimit 200 FL"]
    assert xpath_text(root, "//iwxxm:speedOfMotion/text()")[0] == "5"
    assert xpath_text(root, "//@intensityChange") == ["INTENSIFY", "NO_CHANGE"]
    assert xpath_text(root, "//metce:name/text()") == ["SANTA MARIA"]
    assert _left_out(result, tac) == []
    assert not validation_errors(str(result.xml))


def test_tc_val_strict_019_ash_not_expected_at_the_forecast_time() -> None:
    tac = _sigmet(
        f"VA ERUPTION MT ASHVAL PSN N4315 E02115 VA CLD OBS AT 1200Z {RING} SFC/FL130 NC FCST AT 1600Z NO VA EXP"
    )
    result, root = _run(tac)
    assert "nothingOfOperationalSignificance" in xpath_text(root, f"{FORECAST}//iwxxm:geometry/@nilReason")[0]
    assert _left_out(result, tac) == []
    assert not validation_errors(str(result.xml))


def test_tc_val_strict_019_second_ash_area_that_cannot_be_read_is_named() -> None:
    tac = _sigmet(f"VA CLD OBS AT 1200Z {RING} SFC/FL130 NC AND VA CLD OBS IN ENTIRE FIR SFC/FL200")
    result, root = _run(tac)
    assert xpath_text(root, "//gml:posList/text()") == [RING_POS]
    assert any("IN ENTIRE FIR" in text for text in _left_out(result, tac))


def test_tc_val_strict_019_ash_with_no_area_is_at_the_volcano() -> None:
    result, root = _run(_sigmet("VA ERUPTION MT ASHVAL PSN N4315 E02115 VA CLD FCST SFC/FL130 NC"))
    assert "43.2500 21.2500" in " ".join(xpath_text(root, f"{ANALYSIS}//gml:pos/text()"))
    assert not validation_errors(str(result.xml))


@pytest.mark.parametrize("text", ["VA CLD MOV TO YUDO FIR", "VA CLD MOV TO FIR YUDO"])
def test_tc_val_strict_019_ash_moved_to_another_region(text: str) -> None:
    tac = _sigmet(f"CNL SIGMET A1 101100/101500 {text}")
    result, root = _run(tac)
    assert xpath_text(root, "//iwxxm:volcanicAshMovedToFIR//aixm:designator/text()") == ["YUDO"]
    assert xpath_text(root, "//iwxxm:cancelledReportSequenceNumber/text()") == ["A1"]
    assert _left_out(result, tac) == []
    assert not validation_errors(str(result.xml))


def test_tc_val_strict_019_ash_moved_with_no_region() -> None:
    result, root = _run(_sigmet("CNL SIGMET 1 101100/101500 VA CLD MOV TO FIR"))
    assert root.xpath("//iwxxm:volcanicAshMovedToFIR", namespaces=NS) == []
    assert not validation_errors(str(result.xml))


def test_tc_val_strict_019_wmo_ash_example_with_a_forecast_point() -> None:
    tac = (FIXTURES / "annex3_golden" / "sigmet_va_eggx.tac").read_text(encoding="utf-8")
    moved, count = re.subn(r"(FCST AT 2200Z) WI [^=]*", r"\1 N6000 W01200", tac)
    assert count == 1
    _, root = _run(moved)
    assert "60.0000 -12.0000" in " ".join(xpath_text(root, f"{FORECAST}//gml:pos/text()"))


@pytest.mark.parametrize(
    ("head", "position"),
    [("OF TC CENTRE N1725 E13700", ["17.4167 137.00"]), ("TC", [])],
)
def test_tc_val_strict_019_cyclone_with_no_name_is_nn(head: str, position: list[str]) -> None:
    tac = _sigmet(f"{head} CB OBS AT 1200Z {RING} TOP FL500 NC")
    result, root = _run(tac)
    assert xpath_text(root, "//metce:TropicalCyclone/metce:name/text()") == ["NN"]
    assert xpath_text(root, "//iwxxm:analysis//iwxxm:tropicalCyclonePosition//gml:pos/text()") == position
    assert _left_out(result, tac) == []
    assert not validation_errors(str(result.xml))


def test_tc_val_strict_019_cyclone_with_us_spelling_and_product_identifier() -> None:
    tac = (
        "WSTPAX\nKZAK SIGMET XRAY 1 VALID 231320/231920 PHFO- OAKLAND OCEANIC FIR TC SURIGAE PSN N1725 E13700 CB OBS"
        " AT 1200Z WI 100NM OF TC CENTER TOP FL580 NC FCST AT 1800Z TC CENTER N1730 E13555="
    )
    result, root = _run(tac)
    assert xpath_text(root, f"{FORECAST}//gml:pos/text()") == ["17.50 135.9167"]
    assert xpath_text(root, f"{ANALYSIS}//iwxxm:phenomenonTime//gml:timePosition/text()")[0].endswith("T12:00:00Z")
    assert _left_out(result, tac) == []
    assert not validation_errors(str(result.xml))


# --- AIRMET ---------------------------------------------------------------------


@pytest.mark.parametrize(
    ("body", "path", "expected"),
    [
        ("SFC VIS 1500M BR FG", "iwxxm:surfaceVisibility/text()", ["1500"]),
        ("SFC VIS 1500M (BR FG)", "iwxxm:surfaceVisibilityCause/@xlink:href", ["BR", "FG"]),
        ("BKN CLD 400/3000FT", "iwxxm:cloudBase/text()", ["400"]),
        ("OVC CLD SFC/ABV3000FT", "iwxxm:cloudTopAbove/text()", ["true"]),
        ("BKN CLD 100/900M", "iwxxm:cloudTop/@uom", ["m"]),
        ("SFC WIND 040/40MPS", "iwxxm:surfaceWindSpeed/text()", ["40"]),
        ("SFC WIND 040/60KT", "iwxxm:surfaceWindDirection/text()", ["40"]),
    ],
)
def test_tc_val_strict_019_airmet_values(body: str, path: str, expected: list[str]) -> None:
    tac = _airmet(f"{body} OBS AT 1155Z {RING} STNR NC")
    result, root = _run(tac)
    namespaces = {**NS, "xlink": "http://www.w3.org/1999/xlink"}
    assert [str(value).rsplit("/", 1)[-1] for value in root.xpath(f"{COND}/{path}", namespaces=namespaces)] == expected
    assert xpath_text(root, "//iwxxm:analysis//iwxxm:phenomenonTime//gml:timePosition/text()") == [
        "2014-05-10T11:55:00Z"
    ]
    assert _left_out(result, tac) == []
    assert not validation_errors(str(result.xml))


def test_tc_val_strict_019_airmet_with_two_areas_names_the_time_of_each() -> None:
    area = f"MOD TURB OBS AT 1155Z {RING} TOP ABV FL120 STNR NC"
    tac = _airmet(f"{area} AND {area}")
    result, root = _run(tac)
    assert len(root.xpath(COND, namespaces=NS)) == 2
    assert _left_out(result, tac) == ["OBS AT 1155Z WI", "OBS AT 1155Z WI"]
    assert not validation_errors(str(result.xml))


def test_tc_val_strict_019_outlook_with_no_known_hazard_fails_whole() -> None:
    result = convert(_airmet(f"XXX OBS {RING} NC OTLK VALID 2100/0300 XXX {RING}"), product="AIRMET")
    assert "translationFailedTAC=" in str(result.xml)


@pytest.mark.parametrize("when", ["OBS AT 1210Z", "FCST AT 1150Z", "OBS AT 101155Z"])
def test_tc_val_strict_019_airmet_time_that_the_rules_refuse_is_named(when: str) -> None:
    tac = _airmet(f"ISOL TS {when} {RING} TOP ABV FL100 NC")
    result, _ = _run(tac)
    assert when.split()[-1] in " ".join(_left_out(result, tac))
    assert not validation_errors(str(result.xml))


def test_tc_val_strict_019_national_text_is_named_by_the_other_profiles() -> None:
    chart = _airmet(f"ISOL TS OBS {RING} TOP ABV FL100 NC RMK GFACN31")
    result, _ = _run(chart)
    assert _left_out(result, chart) == ["RMK GFACN31"]
    national, _ = _run(chart, "ca_eccc")
    assert _left_out(national, chart) == []

    outlook = (FIXTURES / "profiles/US_FAA_NWS/AIRMET/valid/airmet_ice_outlook.tac").read_text(encoding="utf-8")
    result, _ = _run(outlook)
    assert _left_out(result, outlook)[0].startswith("OTLK VALID 2100/0300 MOD ICE")
    assert not validation_errors(str(result.xml))

    states = (FIXTURES / "profiles/US_FAA_NWS/SIGMET/valid/sigmet_conv_wst.tac").read_text(encoding="utf-8")
    result, _ = _run(states)
    assert _left_out(result, states) == ["11C", "NE SD"]
    assert not validation_errors(str(result.xml))
    national, _ = _run(states, "iwxxm_us")
    assert _left_out(national, states) == ["11C"]


@pytest.mark.parametrize(
    ("text", "left_out"),
    [("BTN FRZLVL AND FL200", ["FRZLVL"]), ("BTN FRZLVL AND FL200 FRZLVL 060-100", ["FRZLVL 060-100"])],
)
def test_tc_val_strict_019_freezing_level(text: str, left_out: list[str]) -> None:
    tac = _airmet(f"MOD ICE OBS {RING} {text} NC")
    result, _ = _run(tac)
    named = [quoted.removeprefix("BTN ") for quoted in _left_out(result, tac)]
    assert named == left_out


# --- the whole of the test data --------------------------------------------------


def _strings(node: object) -> list[str]:
    if isinstance(node, str):
        return [node]
    children = node.values() if isinstance(node, dict) else node if isinstance(node, list) else []
    return [text for child in children for text in _strings(child)]


def _reports() -> dict[str, str]:
    """One SIGMET or AIRMET of each shape in the quality matrices, the fixtures and the WMO examples."""
    texts: dict[str, str] = {}
    for folder in ("lint", "convert", "validate"):
        for path in sorted((REPO_ROOT / "tests/quality_matrices/testdata" / folder).rglob("*.yml")):
            for case in yaml.safe_load(path.read_text(encoding="utf-8")).get("cases") or []:
                for text in _strings([case.get("tac"), case.get("input")]):
                    texts.setdefault(text, f"{path.stem}/{case.get('bucket')}/{case.get('case_id')}")
    examples = REPO_ROOT / "vendor" / "schemas" / "iwxxm" / "2025-2" / "IWXXM" / "examples"
    for path in sorted([*FIXTURES.rglob("*.tac"), *examples.glob("*.tac"), *examples.glob("*.txt")]):
        texts.setdefault(path.read_text(encoding="utf-8", errors="replace"), path.stem)
    found: dict[str, tuple[str, str]] = {}
    for text, source in texts.items():
        if re.search(r"\b(?:SIGMET|AIRMET)\b", text) and "VALID" in text and "<" not in text:
            found.setdefault(re.sub(r"\d", "#", " ".join(text.split())), (source, text))
    return dict(found.values())


REPORTS = _reports()


def test_tc_val_strict_019_the_test_data_is_found() -> None:
    assert len(REPORTS) > 100


@pytest.mark.parametrize("source", REPORTS)
def test_tc_val_strict_019_every_number_counts(source: str) -> None:
    """Change one digit of each number: the IWXXM or a warning must change too."""
    tac = REPORTS[source]
    product = "AIRMET" if re.search(r"\bAIRMET\b", tac) else "SIGMET"
    xml = convert(tac, product=product).xml or ""
    if "translationFailedTAC=" in xml or not xml:
        pytest.skip("the whole TAC is kept, or an error names the fault")
    assert not validation_errors(xml)

    def _outcome(text: str) -> object:
        result = convert(text, product=product)
        xml = re.sub(r'uuid\.[0-9a-f-]+|(?:translat\w+Time)="[^"]*"', "", result.xml or "")
        return xml, [issue.message for issue in result.issues if issue.code == "TAC_TEXT_LEFT_OUT"]

    body = re.search(r"VALID[^-]*?(?:-|Z\s)", tac)
    assert body is not None
    before = _outcome(tac)
    silent = []
    for number in re.finditer(r"\d+", tac[body.end() :]):
        at = body.end() + number.start()
        changed = "4" if tac[at] != "4" else "3"
        if _outcome(tac[:at] + changed + tac[at + 1 :]) == before:
            silent.append(tac[max(0, at - 15) : at + 10])
    assert silent == []
