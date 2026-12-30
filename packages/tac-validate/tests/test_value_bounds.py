"""Impossible values are errors; unusual ones are warnings, on the value itself.

[Corpus: product §F15] [Corpus: tests]
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest
from tac_validate import lint
from tac_validate.models import Issue
from tac_validate.value_bounds import check_value_bounds

REPO = Path(__file__).resolve().parents[3]
FIXTURES = Path(__file__).parent / "fixtures"
ACCEPT = FIXTURES / "accept"
MANIFEST: dict[str, Any] = json.loads((FIXTURES / "manifest.json").read_text(encoding="utf-8"))
WMO_EXAMPLES = REPO / "vendor" / "schemas" / "iwxxm" / "IWXXM" / "examples"
WMO_PRODUCTS = {
    "airmet": "AIRMET",
    "metar": "METAR",
    "sigmet": "SIGMET",
    "spacewx": "SWXA",
    "speci": "SPECI",
    "taf": "TAF",
    "tc": "TCA",
    "va": "VAA",
    "vona": "VONA",
}

METAR = "METAR TTPP 241200Z 10012KT 9999 -SHRA FEW018 29/24 Q1013 NOSIG="
TAF = "TAF TTPP 241130Z 2412/2512 10012KT 9999 FEW018 BECMG 2422/2424 08006KT="
AREA = "WI N1200 W06000 - N1400 W05800 - N1200 W05600 - N1000 W05800 - N1200 W06000"
SIGMET = f"TTZP SIGMET 2 VALID 241200/241600 TTPP- TTZP PIARCO FIR EMBD TS OBS AT 1150Z {AREA} TOP FL450 MOV W 10KT NC="
AIRMET = (
    f"TTZP AIRMET 1 VALID 241200/241600 TTPP- TTZP PIARCO FIR MOD TURB OBS AT 1150Z {AREA} FL090/150 MOV W 10KT NC="
)
VAA = """VA ADVISORY
DTG: 20240923/0130Z
VAAC: TOKYO
VOLCANO: KARYMSKY 300130
PSN: N5403 E15927
AREA: RUSSIA
SOURCE ELEV: 1536M AMSL
ADVISORY NR: 2024/4
INFO SOURCE: HIMAWARI-9
ERUPTION DETAILS: VA EMISSIONS CONTINUING
OBS VA DTG: 23/0100Z
OBS VA CLD: SFC/FL100 N5400 E15930 - N5400 E16100 - N5300 E16100 - N5400 E15930 MOV E 20KT
FCST VA CLD +6 HR: 23/0700Z SFC/FL100 N5400 E15930 - N5400 E16100 - N5300 E16100 - N5400 E15930
FCST VA CLD +12 HR: 23/1300Z NO VA EXP
FCST VA CLD +18 HR: 23/1900Z NO VA EXP
RMK: NIL
NXT ADVISORY: 20240923/0730Z="""
TCA = """TC ADVISORY
DTG: 20040925/1900Z
TCAC: YUFO
TC: GLORIA
ADVISORY NR: 2004/13
OBS PSN: 25/1800Z N2706 W07306
CB: WI 250NM OF TC CENTRE TOP FL500
MOV: NW 20KMH
INTST CHANGE: INTSF
C: 965HPA
MAX WIND: 22MPS
FCST PSN +6 HR: 25/2200Z N2748 W07350
FCST MAX WIND +6 HR: 22MPS
RMK: NIL
NXT MSG: 20040925/2000Z="""
SWXA = (ACCEPT / "swxa_sx1_no_further.tac").read_text(encoding="utf-8")
VONA = (WMO_EXAMPLES / "vona-A7-1.tac").read_text(encoding="utf-8")
BASES = {
    "METAR": METAR,
    "TAF": TAF,
    "SIGMET": SIGMET,
    "AIRMET": AIRMET,
    "VAA": VAA,
    "TCA": TCA,
    "SWXA": SWXA,
    "VONA": VONA,
}

# product, text in the good report, bad text, marked value, code
ERRORS = [
    # Calendar and clock
    ("METAR", "241200Z", "242500Z", "242500Z", "TIME_IMPOSSIBLE"),
    ("METAR", "241200Z", "241260Z", "241260Z", "TIME_IMPOSSIBLE"),
    ("METAR", "241200Z", "001200Z", "001200Z", "TIME_IMPOSSIBLE"),
    ("METAR", "241200Z", "242430Z", "242430Z", "TIME_IMPOSSIBLE"),
    ("TAF", "241130Z", "321130Z", "321130Z", "TIME_IMPOSSIBLE"),
    ("TAF", "2412/2512", "2412/2525", "2412/2525", "TIME_IMPOSSIBLE"),
    ("TAF", "2422/2424", "2425/2426", "2425/2426", "TIME_IMPOSSIBLE"),
    ("TAF", "BECMG 2422/2424 08006KT", "FM252590 08006KT 9999 FEW018", "FM252590", "TIME_IMPOSSIBLE"),
    ("SIGMET", "241200/241600", "321200/321600", "321200/321600", "TIME_IMPOSSIBLE"),
    ("SIGMET", "1150Z", "1175Z", "1175Z", "TIME_IMPOSSIBLE"),
    ("AIRMET", "1150Z", "1175Z", "1175Z", "TIME_IMPOSSIBLE"),
    ("VAA", "20240923/0130Z", "20241323/0130Z", "20241323/0130Z", "TIME_IMPOSSIBLE"),
    ("VAA", "20240923/0130Z", "20240931/0130Z", "20240931/0130Z", "TIME_IMPOSSIBLE"),
    ("VAA", "23/0100Z", "35/0100Z", "35/0100Z", "TIME_IMPOSSIBLE"),
    ("TCA", "25/1800Z", "25/2560Z", "25/2560Z", "TIME_IMPOSSIBLE"),
    ("SWXA", "20201108/0100Z", "20201508/0100Z", "20201508/0100Z", "TIME_IMPOSSIBLE"),
    ("VONA", "20240216/0130Z", "20240230/0130Z", "20240230/0130Z", "TIME_IMPOSSIBLE"),
    # Order of times
    ("TAF", "2412/2512", "2512/2412", "2512/2412", "PERIOD_END_BEFORE_START"),
    ("TAF", "2422/2424", "2424/2422", "2424/2422", "PERIOD_END_BEFORE_START"),
    ("SIGMET", "241200/241600", "241600/241200", "241600/241200", "PERIOD_END_BEFORE_START"),
    ("AIRMET", "241200/241600", "241200/241200", "241200/241200", "PERIOD_END_BEFORE_START"),
    ("TAF", "2422/2424", "2622/2624", "2622/2624", "CHANGE_OUTSIDE_PERIOD"),
    ("TAF", "2422/2424", "2410/2414", "2410/2414", "CHANGE_OUTSIDE_PERIOD"),
    ("TAF", "BECMG 2422/2424 08006KT", "FM261200 08006KT 9999 FEW018", "FM261200", "CHANGE_OUTSIDE_PERIOD"),
    ("VAA", "20240923/0730Z", "20240920/0730Z", "20240920/0730Z", "NEXT_ISSUE_BEFORE_THIS"),
    ("TCA", "20040925/2000Z", "20040925/1800Z", "20040925/1800Z", "NEXT_ISSUE_BEFORE_THIS"),
    # Wind
    ("METAR", "10012KT", "36112KT", "36112KT", "WIND_DIRECTION_IMPOSSIBLE"),
    ("METAR", "10012KT", "10012KT 040V400", "040V400", "WIND_DIRECTION_IMPOSSIBLE"),
    ("TAF", "10012KT", "40012KT", "40012KT", "WIND_DIRECTION_IMPOSSIBLE"),
    ("METAR", "10012KT", "10012G10KT", "10012G10KT", "WIND_GUST_NOT_ABOVE_MEAN"),
    ("TAF", "10012KT", "10012G12KT", "10012G12KT", "WIND_GUST_NOT_ABOVE_MEAN"),
    ("METAR", "10012KT", "100251KT", "100251KT", "WIND_SPEED_IMPOSSIBLE"),
    ("TAF", "10012KT", "10012G260KT", "10012G260KT", "WIND_SPEED_IMPOSSIBLE"),
    ("METAR", "10012KT", "100129MPS", "100129MPS", "WIND_SPEED_IMPOSSIBLE"),
    ("TCA", "MAX WIND: 22MPS", "MAX WIND: 220MPS", "220MPS", "WIND_SPEED_IMPOSSIBLE"),
    ("TCA", "MAX WIND: 22MPS", "MAX WIND: 201KT", "201KT", "WIND_SPEED_IMPOSSIBLE"),
    # Temperature and pressure
    ("METAR", "29/24", "75/24", "75/24", "TEMPERATURE_IMPOSSIBLE"),
    ("METAR", "29/24", "M95/M96", "M95/M96", "TEMPERATURE_IMPOSSIBLE"),
    ("TAF", "FEW018", "FEW018 TX75/2418Z TN20/2506Z", "TX75/2418Z", "TEMPERATURE_IMPOSSIBLE"),
    ("METAR", "Q1013", "Q0800", "Q0800", "PRESSURE_IMPOSSIBLE"),
    ("METAR", "Q1013", "Q1101", "Q1101", "PRESSURE_IMPOSSIBLE"),
    ("METAR", "Q1013", "A2509", "A2509", "PRESSURE_IMPOSSIBLE"),
    ("METAR", "Q1013", "A3999", "A3999", "PRESSURE_IMPOSSIBLE"),
    ("TCA", "965HPA", "849HPA", "849HPA", "PRESSURE_IMPOSSIBLE"),
    ("TCA", "965HPA", "1051HPA", "1051HPA", "PRESSURE_IMPOSSIBLE"),
    # Places and heights
    ("METAR", "9999 ", "9999 R45/1200 ", "R45/1200", "RUNWAY_IMPOSSIBLE"),
    ("METAR", "9999 ", "9999 R00/1200 ", "R00/1200", "RUNWAY_IMPOSSIBLE"),
    ("SIGMET", "N1400 W05800", "N9500 W05800", "N9500", "POSITION_IMPOSSIBLE"),
    ("SIGMET", "N1400 W05800", "N1400 W19000", "W19000", "POSITION_IMPOSSIBLE"),
    ("VAA", "N5403 E15927", "N9001 E15927", "N9001", "POSITION_IMPOSSIBLE"),
    ("TCA", "N2706 W07306", "N2706 W18001", "W18001", "POSITION_IMPOSSIBLE"),
    ("VONA", "N5403 E15927", "N5403 E19927", "E19927", "POSITION_IMPOSSIBLE"),
    ("SIGMET", "TOP FL450", "FL450/250", "FL450/250", "LEVELS_REVERSED"),
    ("VAA", "SFC/FL100", "FL300/100", "FL300/100", "LEVELS_REVERSED"),
    ("VAA", "1536M", "8101M", "8101M", "ELEVATION_IMPOSSIBLE"),
    ("VONA", "1536M", "27001FT", "27001FT", "ELEVATION_IMPOSSIBLE"),
    # Numbers
    ("VAA", "2024/4", "4", "4", "ADVISORY_NUMBER_FORMAT"),
    ("TCA", "2004/13", "13", "13", "ADVISORY_NUMBER_FORMAT"),
    ("SWXA", "2020/1", "1", "1", "ADVISORY_NUMBER_FORMAT"),
    ("SIGMET", "SIGMET 2", "SIGMET 2222", "2222", "SEQUENCE_NUMBER_FORMAT"),
    ("AIRMET", "AIRMET 1", "AIRMET X", "X", "SEQUENCE_NUMBER_FORMAT"),
]
WARNINGS = [
    ("TAF", "2412/2512", "2412/2519", "2412/2519", "TAF_PERIOD_UNUSUAL"),
    ("TAF", "10012KT", "10012G100KT", "10012G100KT", "WIND_SPEED_UNUSUAL"),
    ("TAF", "10012KT", "10052MPS", "10052MPS", "WIND_SPEED_UNUSUAL"),
    ("METAR", "FEW018", "FEW601", "FEW601", "CLOUD_BASE_UNUSUAL"),
    ("VAA", "N5403 E15927", "N5461 E15927", "N5461", "POSITION_MINUTES_UNUSUAL"),
    ("TCA", "N2706 W07306", "N2706 W07366", "W07366", "POSITION_MINUTES_UNUSUAL"),
    ("SIGMET", "TOP FL450", "TOP FL999", "FL999", "LEVEL_UNUSUAL"),
    ("VAA", "SFC/FL100", "SFC/FL651", "FL651", "LEVEL_UNUSUAL"),
    ("SIGMET", "MOV W 10KT", "MOV W 151KT", "151KT", "MOVEMENT_SPEED_UNUSUAL"),
    ("TCA", "NW 20KMH", "NW 301KMH", "301KMH", "MOVEMENT_SPEED_UNUSUAL"),
    ("SIGMET", "MOV W 10KT", "MOV W", "MOV W", "MOVEMENT_WITHOUT_SPEED"),
    ("AIRMET", "MOV W 10KT", "MOV NNE", "MOV NNE", "MOVEMENT_WITHOUT_SPEED"),
    ("TCA", "250NM", "1001NM", "1001NM", "CB_RADIUS_UNUSUAL"),
]
# The value at each limit, and forms that look wrong but are allowed.
ALLOWED = [
    ("METAR", "241200Z", "242400Z"),
    ("METAR", "10012KT", "36012KT"),
    ("METAR", "10012KT", "10012KT 360V050"),
    ("METAR", "10012KT", "100P99KT"),
    ("METAR", "10012KT", "VRB02KT"),
    ("METAR", "10012KT", "/////KT"),
    ("METAR", "29/24", "60/24"),
    ("METAR", "29/24", "M90/M90"),
    ("METAR", "29/24", "/////"),
    ("METAR", "Q1013", "Q0850"),
    ("METAR", "Q1013", "Q1100"),
    ("METAR", "Q1013", "A3248"),
    ("METAR", "Q1013", "Q////"),
    ("METAR", "9999 ", "9999 R36L/1200 "),
    ("METAR", "9999 ", "9999 R88/190055 "),
    ("METAR", "FEW018", "FEW600"),
    ("METAR", "NOSIG", "RMK 40012KT 75/24 Q0800"),
    ("TAF", "2412/2512", "2412/2518"),
    (
        "TAF",
        "241130Z 2412/2512 10012KT 9999 FEW018 BECMG 2422/2424",
        "281130Z 2812/0112 10012KT 9999 FEW018 BECMG 0102/0104",
    ),
    (
        "TAF",
        "241130Z 2412/2512 10012KT 9999 FEW018 BECMG 2422/2424",
        "311130Z 3112/0112 10012KT 9999 FEW018 BECMG 3122/3124",
    ),
    ("SIGMET", "241200/241600", "312200/010200"),
    ("SIGMET", "MOV W 10KT", "STNR"),
    ("SIGMET", "N1400 W05800", "N90 W180"),
    ("SIGMET", "TOP FL450", "TOP ABV FL650"),
    ("SIGMET", "SIGMET 2", "SIGMET T01"),
    ("SIGMET", "SIGMET 2", "SIGMET 30C"),
    ("AIRMET", "FL090/150", "SFC/FL150"),
    ("VAA", "1536M AMSL", "UNKNOWN"),
    ("VAA", "1536M", "8100M"),
    ("VAA", "20240923/0730Z", "NO FURTHER ADVISORIES"),
    ("TCA", "965HPA", "850HPA"),
    ("TCA", "MAX WIND: 22MPS", "MAX WIND: 200KT"),
    ("TCA", "20040925/2000Z", "NO MSG EXP"),
]


def _swap(product: str, old: str, new: str) -> str:
    base = BASES[product]
    assert old in base, (product, old)
    return base.replace(old, new, 1)


def _marked(tac: str, issue: Issue) -> str:
    assert issue.start is not None
    assert issue.end is not None
    return tac[issue.start : issue.end]


@pytest.mark.parametrize(("product", "old", "new", "value", "code"), ERRORS)
def test_impossible_value_is_an_error_on_the_value(product: str, old: str, new: str, value: str, code: str) -> None:
    tac = _swap(product, old, new)
    found = [item for item in lint(tac, product=product, profile="icao_2025").issues if item.code == code]
    assert [(item.severity, _marked(tac, item)) for item in found] == [("error", value)]


@pytest.mark.parametrize(("product", "old", "new", "value", "code"), WARNINGS)
def test_unusual_value_is_a_warning_on_the_value(product: str, old: str, new: str, value: str, code: str) -> None:
    tac = _swap(product, old, new)
    found = [item for item in lint(tac, product=product, profile="icao_2025").issues if item.code == code]
    assert [(item.severity, _marked(tac, item)) for item in found] == [("warning", value)]


@pytest.mark.parametrize(("product", "old", "new"), ALLOWED)
def test_value_at_the_limit_is_allowed(product: str, old: str, new: str) -> None:
    assert check_value_bounds(_swap(product, old, new), product) == []


@pytest.mark.parametrize("product", sorted(BASES))
def test_good_report_has_no_finding(product: str) -> None:
    assert check_value_bounds(BASES[product], product) == []


def test_each_report_of_a_text_is_checked_on_its_own() -> None:
    second = TAF.replace("2412/2512", "2612/2712").replace("2422/2424", "2622/2624")
    assert check_value_bounds(f"{TAF}\n{second}", "TAF") == []
    assert check_value_bounds(f"{TAF[:-1]}\n{second}", "TAF") == []
    late = second.replace("2622/2624", "2422/2424")
    issues = check_value_bounds(f"{TAF}\n{late}", "TAF")
    assert [(item.code, item.start) for item in issues] == [
        ("CHANGE_OUTSIDE_PERIOD", f"{TAF}\n{late}".rindex("2422/2424"))
    ]


def _accepted() -> list[tuple[str, Path]]:
    ours = [(path.name.split("_")[0].upper(), path) for path in sorted(ACCEPT.glob("*.tac"))]
    wmo = [(WMO_PRODUCTS[path.name.split("-")[0]], path) for path in sorted(WMO_EXAMPLES.glob("*.tac"))]
    return ours + wmo


@pytest.mark.parametrize(("product", "path"), [pytest.param(p, f, id=f.name) for p, f in _accepted()])
def test_accepted_report_gets_no_new_error(product: str, path: Path) -> None:
    issues = check_value_bounds(path.read_text(encoding="utf-8"), product)
    assert [(item.code, item.message) for item in issues if item.severity == "error"] == []


@pytest.mark.parametrize("case", MANIFEST["value_checks"], ids=lambda case: case["id"])
def test_packaged_example_gives_its_code(case: dict[str, Any]) -> None:
    """The fixture files hold one example of a value rule for each product that must have one."""
    tac = (FIXTURES / case["tac"]).read_text(encoding="utf-8")
    report = lint(tac, product=case["product"], profile="annex3")
    assert set(case["expected_codes"]) <= {issue.code for issue in report.issues if issue.start is not None}
    assert report.ok is case["ok"]
