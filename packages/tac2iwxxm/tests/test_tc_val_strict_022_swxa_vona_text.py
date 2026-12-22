"""TC-VAL-STRICT-022: each part of a space weather advisory or VONA is in the IWXXM or in a warning.

Spec: docs/test-plan.csv TC-VAL-STRICT-022.
[Corpus: tests] [Corpus: product §F28] [Corpus: product §F32] [Corpus: domain]
"""

from __future__ import annotations

import re
import sys
from pathlib import Path
from typing import Any

import pytest
from lxml import etree

from tac2iwxxm import ConvertResult, convert

sys.path.insert(0, str(Path(__file__).parent / "fixtures"))

from advisory_line_helpers import NIL, validation_errors, with_line, xpath_text
from left_out_text_helpers import left_out, reports_of_each_shape, silent_numbers

SWXA = """SWX ADVISORY
DTG: 20201108/0100Z
SWXC: DONLON
SWX EFFECT: GNSS
ADVISORY NR: 2020/2
NR RPLC: 2020/1
OBS SWX: 08/0100Z MOD HNH HSH W180-E180
FCST SWX +6 HR: 08/0700Z SEV HNH
FCST SWX +12 HR: 08/1300Z NO SWX EXP
FCST SWX +18 HR: 08/1900Z NO SWX EXP
FCST SWX +24 HR: 09/0100Z NOT AVBL
RMK: NIL
NXT ADVISORY: WILL BE ISSUED BY 20201108/0700Z="""

VONA = """VONA
DTG: 20260216/0130Z
VOLCANO: ETNA 211060
PSN: N3744 E01500
AREA: ITALY
SOURCE ELEV: 3357M AMSL
NOTICE NR: 2026/7
CURRENT COLOUR CODE: ORANGE
PREVIOUS COLOUR CODE: YELLOW
SVO: INGV
ACT STS: ERUPTION ONGOING
ONSET: 20260216/0100Z
DUR: 2HR
VA CLD HGT: 6000M AMSL
HGT SOURCE: GRD OBSERVER
MOV: SW
CTC: DUTY DESK
RMK: NIL
NXT NOTICE: WILL BE ISSUED BY 20260217/0130Z"""

LOCATION = "//iwxxm:locationIndicator/@xlink:href"
ANALYSIS_TIME = "//iwxxm:SpaceWeatherAnalysis/iwxxm:phenomenonTime//gml:timePosition/text()"
INTENSITY = "//iwxxm:intensity/text()"
ASH = "//iwxxm:MeteorologicalFeature[gml:identifier/@codeSpace='http://vona/volcanic_ash_cloud']"


def run(tac: str) -> tuple[ConvertResult, Any]:
    """Convert to a valid document."""
    result = convert(tac, product="VONA" if "VOLCANO:" in tac else "SWXA")
    assert result.ok, result.issues
    assert "translationFailedTAC" not in result.xml
    assert validation_errors(result.xml) == []
    return result, etree.fromstring(result.xml.encode())


def texts(root: Any, path: str) -> list[str]:
    names = {
        "iwxxm": "http://icao.int/iwxxm/2025-2",
        "gml": "http://www.opengis.net/gml/3.2",
        "aixm": "http://www.aixm.aero/schema/5.1.1",
        "xlink": "http://www.w3.org/1999/xlink",
    }
    return [str(value).strip() for value in root.xpath(path, namespaces=names)]


def test_tc_val_strict_022_a_complete_report_has_no_warning() -> None:
    for tac in (SWXA, VONA):
        assert left_out(run(tac)[0], tac) == []


@pytest.mark.parametrize(
    ("label", "line", "quoted"),
    [
        ("DTG", "DTG: 20201108/0100Z APPROX", ["APPROX"]),
        ("SWX EFFECT", "SWX EFFECT: GNSS AND AURORA", ["AND AURORA"]),
        ("NR RPLC", "NR RPLC: 2020/1 2020/3 2020/4 2020/5 2020/6", ["2020/6"]),
        ("OBS SWX", "OBS SWX: 08/0100Z MOD HNH POLAR CAP", ["POLAR CAP"]),
        ("OBS SWX", "OBS SWX: 08/0100Z MOD HNH SEV", ["SEV"]),
        ("OBS SWX", "OBS SWX: 08/0100Z HNH ABV FL300", ["HNH ABV FL300"]),
        ("OBS SWX", "OBS SWX: 08/0100Z MOD N80 W180-N70 W075", ["MOD N80 W180-N70 W075"]),
        ("OBS SWX", "OBS SWX: 08/0100Z MOD DAYSIDE E120-W060", ["E120-W060"]),
        ("OBS SWX", "OBS SWX: 08/2500Z MOD HNH", ["08/2500Z"]),
        ("OBS SWX", "OBS SWX: 08/0100Z MOD HNH ABV FL300 FL400-500", ["FL400-500"]),
        ("OBS SWX", "OBS SWX: 08/0100Z NO SWX EXP TILL LATER", ["TILL LATER"]),
        ("OBS SWX", "OBS SWX: 08/0100Z MOD HNH\nFCST SWX: 08/0100Z MOD MNH", ["08/0100Z MOD MNH"]),
        ("OBS SWX", "OBS SWX: 08/0100Z MOD HNH\nOBS SWX: 08/0200Z MOD MNH", ["08/0200Z MOD MNH"]),
        ("ADVISORY NR", "ADVISORY NR: 2020/2\nWIND: 340KM/S\nFAST", ["WIND: 340KM/S FAST"]),
        ("ADVISORY NR", "ADVISORY NR: 2020/2\nSTATUS: DRAFT", ["DRAFT"]),
        ("FCST SWX +24 HR", "FCST SWX +36 HR: 09/1300Z MOD HNH", ["FCST SWX +36 HR: 09/1300Z MOD HNH"]),
        ("NXT ADVISORY", "NXT ADVISORY: 20201108/0700Z OR WHEN NEEDED", ["OR WHEN NEEDED"]),
        ("NXT ADVISORY", "NXT ADVISORY: 20201345/0700Z", ["20201345/0700Z"]),
        ("NXT ADVISORY", "NXT ADVISORY: NO FURTHER ADVISORIES THIS WEEK", ["THIS WEEK"]),
    ],
)
def test_tc_val_strict_022_swxa_text_is_quoted(label: str, line: str, quoted: list[str]) -> None:
    tac = with_line(SWXA, label, line)
    assert left_out(run(tac)[0], tac) == quoted


@pytest.mark.parametrize(
    ("label", "line", "quoted"),
    [
        ("DTG", "DTG: 20260216/0130Z EST", ["EST"]),
        ("PSN", "PSN: N3744 E01500 EST", ["EST"]),
        ("PSN", "PSN: N9944 E01500", ["N9944 E01500"]),
        ("SOURCE ELEV", "SOURCE ELEV: 3357M AMSL (3000M)", ["(3000M)"]),
        ("SOURCE ELEV", "SOURCE ELEV: HIGH", ["HIGH"]),
        ("CURRENT COLOUR CODE", "CURRENT COLOUR CODE: PURPLE", ["PURPLE"]),
        ("PREVIOUS COLOUR CODE", "PREVIOUS COLOUR CODE: YELLOW FOR 2 DAYS", ["FOR 2 DAYS"]),
        ("ACT STS", "ACT STS: GROWING", ["GROWING"]),
        ("ONSET", "ONSET: THIS MORNING", ["THIS MORNING"]),
        ("VA CLD HGT", "VA CLD HGT: ABV THE SUMMIT", ["ABV THE SUMMIT"]),
        ("MOV", "MOV: SW 20KT", ["20KT"]),
        ("MOV", "MOV: SSW", ["SSW"]),
        ("AREA", "AREA: ITALY\nWX: RAIN", ["WX: RAIN"]),
        ("VONA", "VONA 12", ["12"]),
    ],
)
def test_tc_val_strict_022_vona_text_is_quoted(label: str, line: str, quoted: list[str]) -> None:
    tac = VONA.replace("VONA\n", line + "\n", 1) if label == "VONA" else with_line(VONA, label, line)
    assert left_out(run(tac)[0], tac) == quoted


def test_tc_val_strict_022_a_duration_keeps_its_own_warning() -> None:
    tac = with_line(VONA, "DUR", "DUR: ONGOING")
    result, _ = run(tac)
    assert [issue.code for issue in result.issues if issue.severity == "warning"] == ["VONA_DUR_UNREADABLE"]


@pytest.mark.parametrize("label", ["FCST SWX +6HR:", "FCST SWX +06 HR:", "FCST  SWX + 6 HRS :", "FCST SWX +6 HR"])
def test_tc_val_strict_022_forecast_label_spelling(label: str) -> None:
    tac = SWXA.replace("FCST SWX +6 HR:", label)
    result, root = run(tac)
    assert left_out(result, tac) == []
    assert len(texts(root, ANALYSIS_TIME)) == 5
    assert "SEV" in texts(root, INTENSITY)


def test_tc_val_strict_022_forecast_in_the_next_month() -> None:
    tac = SWXA.replace("20201108/0100Z", "20201130/1900Z").replace(" 09/0100Z", " 01/1900Z").replace(" 08/", " 30/")
    _, root = run(tac)
    assert texts(root, ANALYSIS_TIME)[-1] == "2020-12-01T19:00:00Z"


def test_tc_val_strict_022_longitudes_limit_the_band() -> None:
    tac = with_line(SWXA, "OBS SWX", "OBS SWX: 08/0100Z MOD HNH EQS E120-W06030")
    result, root = run(tac)
    assert left_out(result, tac) == []
    rings = [" ".join(ring.split()) for ring in texts(root, "(//iwxxm:SpaceWeatherAnalysis)[1]//gml:posList/text()")]
    assert rings[0] == "60 120 90 120 90 -150.25 90 -60.50 60 -60.50 60 -150.25 60 120"
    assert rings[1].startswith("-30 120 0 120")
    assert [href.rsplit("/", 1)[1] for href in texts(root, f"(//iwxxm:SpaceWeatherAnalysis)[1]{LOCATION}")] == [
        "HNH",
        "EQS",
    ]


def test_tc_val_strict_022_levels_and_polygon_of_each_intensity() -> None:
    line = "OBS SWX: 08/0100Z SEV HNH FL300-450 MOD MNH N80 W180-N70 W075-N60 E015 ABV FL400"
    tac = with_line(SWXA, "OBS SWX", line)
    result, root = run(tac)
    assert left_out(result, tac) == []
    first = "(//iwxxm:SpaceWeatherAnalysis)[1]"
    assert texts(root, f"{first}//aixm:lowerLimit/text()") == ["300", "400", "400"]
    assert texts(root, f"{first}//aixm:upperLimit/text()") == ["450"]
    assert " ".join(texts(root, f"{first}//gml:posList/text()")[-1].split()) == "80 -180 70 -75 60 15 80 -180"


def test_tc_val_strict_022_a_level_at_the_end_holds_for_the_line() -> None:
    _, root = run(with_line(SWXA, "OBS SWX", "OBS SWX: 08/0100Z SEV HNH MOD MNH ABV FL340"))
    assert texts(root, "//aixm:lowerLimit/text()") == ["340", "340"]
    _, root = run(with_line(SWXA, "OBS SWX", "OBS SWX: 08/0100Z SEV HNH ABV FL340 MOD MNH"))
    assert texts(root, "//aixm:lowerLimit/text()") == ["340"]


def test_tc_val_strict_022_intensity_of_the_effect_line() -> None:
    tac = with_line(SWXA, "SWX EFFECT", "SWX EFFECT: HF COM SEV AND GNSS MOD")
    tac = with_line(tac, "OBS SWX", "OBS SWX: 08/0100Z HNH")
    result, root = run(tac)
    assert left_out(result, tac) == []
    assert texts(root, "//iwxxm:effect/text()") == ["HF_COM", "GNSS"]
    assert texts(root, INTENSITY)[:2] == ["SEV", "MOD"]
    earlier = convert(tac, product="SWXA", iwxxm_version="2023-1").xml
    assert re.findall(r"SpaceWxPhenomena/(\w+)", earlier) == ["HF_COM_SEV", "GNSS_MOD"]
    # The regions hold no intensity there, so the region is written once.
    assert earlier.split("</iwxxm:analysis>")[0].count("<iwxxm:region>") == 1


def test_tc_val_strict_022_missing_lines_are_nil() -> None:
    tac = "SWX ADVISORY\nDTG: 20201108/0100Z\nSWXC: DONLON\nSWX EFFECT: GNSS\nNR RPLC: NIL"
    result, root = run(tac)
    assert left_out(result, tac) == []
    for name in ("advisoryNumber", "analysis", "remarks", "nextAdvisoryTime"):
        assert texts(root, f"/*/iwxxm:{name}/@nilReason") == [f"{NIL}missing"], name


def test_tc_val_strict_022_swxa_with_no_known_effect_is_not_translated() -> None:
    # IWXXM needs an effect, and it has no nil form.
    result = convert(with_line(SWXA, "SWX EFFECT", "SWX EFFECT: AURORA"), product="SWXA")
    assert "translationFailedTAC=" in result.xml
    assert any("SWX EFFECT" in issue.message for issue in result.issues)
    assert validation_errors(result.xml) == []


def test_tc_val_strict_022_ash_height_as_flight_level() -> None:
    tac = with_line(VONA, "VA CLD HGT", "VA CLD HGT: FL250")
    result, root = run(tac)
    assert left_out(result, tac) == []
    assert xpath_text(root, f"{ASH}//iwxxm:elevation/@uom") == ["FL"]
    assert xpath_text(root, f"{ASH}//iwxxm:elevation/text()") == ["250"]
    assert xpath_text(root, f"{ASH}//iwxxm:verticalReference/text()") == ["STD"]
    assert xpath_text(root, "//iwxxm:upperElevation/@uom") == ["FL"]


def test_tc_val_strict_022_ash_movement_without_a_height() -> None:
    tac = with_line(VONA, "VA CLD HGT", "VA CLD HGT: UNKNOWN")
    result, root = run(tac)
    assert left_out(result, tac) == []
    assert xpath_text(root, f"{ASH}//iwxxm:movement/text()") == ["SW"]
    assert xpath_text(root, f"{ASH}/iwxxm:phenomenonGeometry/@nilReason") == [f"{NIL}missing"]


def test_tc_val_strict_022_no_ash_cloud_produced() -> None:
    tac = VONA
    for label in ("VA CLD HGT", "HGT SOURCE", "MOV"):
        tac = with_line(tac, label, f"{label}: NO VA CLD PRODUCED")
    result, root = run(tac)
    assert left_out(result, tac) == []
    assert xpath_text(root, ASH + "/@gml:id") == []


def test_tc_val_strict_022_heights_in_two_units_and_no_heights() -> None:
    _, root = run(with_line(VONA, "SOURCE ELEV", "SOURCE ELEV: 11,014 FT (3357 M) AMSL"))
    assert xpath_text(root, "//iwxxm:sourceElevation//iwxxm:elevation/text()") == ["3357"]
    tac = with_line(with_line(VONA, "SOURCE ELEV", "SOURCE ELEV: UNKNOWN"), "VA CLD HGT", "VA CLD HGT: NIL")
    _, root = run(tac)
    assert xpath_text(root, "//iwxxm:lowerElevation/@nilReason") == [f"{NIL}missing"]
    assert xpath_text(root, "//iwxxm:upperElevation/@nilReason") == [f"{NIL}missing"]


def test_tc_val_strict_022_movement_unknown_is_a_schema_value() -> None:
    _, root = run(with_line(VONA, "MOV", "MOV: UNKNOWN"))
    assert xpath_text(root, f"{ASH}//iwxxm:movement/text()") == ["UNKNOWN"]


def test_tc_val_strict_022_position_with_tenths() -> None:
    _, root = run(with_line(VONA, "PSN", "PSN: N37449 E015006"))
    assert xpath_text(root, "//gml:Point/gml:pos/text()") == ["37.75 15.01"]


@pytest.mark.parametrize(
    "tac",
    ["VONA\nINVALID INVALID", 'VONA\nDTG: 20260216/0130Z\nSVO: INGV\nRMK: SEE "A" & <B>', "VONA\nDTG: BAD"],
)
def test_tc_val_strict_022_an_untranslated_vona_is_valid(tac: str) -> None:
    """A VONA has no ``translationFailedTAC`` attribute, so the TAC is in the remarks."""
    result = convert(tac, product="VONA", emit_translation_centre=True, translation_centre_designator="YUDO")
    assert any(issue.code == "TRANSLATION_FAILED" for issue in result.issues)
    assert validation_errors(result.xml) == []
    root = etree.fromstring(result.xml.encode())
    assert xpath_text(root, "/*/iwxxm:remarks/text()") == ["translationFailedTAC: " + " ".join(tac.split())]
    assert xpath_text(root, "/*/gml:identifier/text()") != []


def test_tc_val_strict_022_a_vona_has_no_translation_centre_attributes() -> None:
    result = convert(VONA, product="VONA", emit_translation_centre=True, translation_centre_designator="YUDO")
    assert validation_errors(result.xml) == []


REPORTS = reports_of_each_shape(lambda text: re.search(r"(?m)^(?:SWX ADVISORY|VONA)\b", text))


def test_tc_val_strict_022_the_test_data_is_found() -> None:
    assert len(REPORTS) > 20


@pytest.mark.parametrize("source", REPORTS)
def test_tc_val_strict_022_every_number_counts(source: str) -> None:
    """Change one digit of each number: the IWXXM or a warning must change too."""
    tac = REPORTS[source]
    product = "VONA" if "VOLCANO" in tac else "SWXA"
    xml = convert(tac, product=product).xml or ""
    assert not xml or validation_errors(xml) == []
    if "translationFailedTAC" in xml or not xml:
        pytest.skip("the whole TAC is kept, or an error names the fault")
    title = re.search(r"(?m)^(?:SWX ADVISORY|VONA)\b", tac)
    assert title is not None
    assert silent_numbers(tac, product=product, start=title.end()) == []
