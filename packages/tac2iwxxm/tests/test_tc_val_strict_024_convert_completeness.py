"""TC-VAL-STRICT-024: each group of a report is in the IWXXM or in an issue, on every conversion.

Spec: docs/test-plan.csv TC-VAL-STRICT-024.
[Corpus: tests] [Corpus: product §F6] [Corpus: domain]
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

import pytest
from tac2iwxxm.completeness import append_lost_group_issues, lost_words
from tac2iwxxm.models import INCOMPLETE_CODES, ConvertIssue

from tac2iwxxm import ConvertResult, convert

sys.path.insert(0, str(Path(__file__).parent / "fixtures"))

from advisory_line_helpers import REPO_ROOT, TCA, VAA, WMO

METAR = "METAR TTPP 111800Z 09012KT 9999 FEW022 31/24 Q1013 NOSIG="
EXAMPLES = REPO_ROOT / "vendor" / "schemas" / "iwxxm" / "2025-2" / "IWXXM" / "examples"
OFFICIAL = sorted(
    path for folder in (EXAMPLES, WMO) for path in folder.rglob("*.tac") if "translation-failed" not in path.name
)
KINDS = {
    "VA ADVISORY": "VAA",
    "TC ADVISORY": "TCA",
    "SWX ADVISORY": "SWXA",
    "VONA": "VONA",
    "SIGMET": "SIGMET",
    "AIRMET": "AIRMET",
    "SPECI": "SPECI",
    "METAR": "METAR",
    "TAF": "TAF",
}


def _product(tac: str) -> str:
    return next(product for title, product in KINDS.items() if re.search(rf"\b{title}\b", tac))


def _not_converted(result: ConvertResult, tac: str) -> list[str]:
    """Text of the warnings; each one points at that text in the TAC."""
    issues = [issue for issue in result.issues if issue.code == "TAC_GROUP_NOT_CONVERTED"]
    assert all(issue.severity == "warning" for issue in issues)
    for issue in issues:
        assert f'"{" ".join(tac[issue.start : issue.end].split())}"' in issue.message
    return [tac[issue.start : issue.end] for issue in issues]


@pytest.mark.parametrize("path", OFFICIAL, ids=lambda path: path.stem)
def test_wmo_examples_give_no_false_warning(path: Path) -> None:
    tac = path.read_text(encoding="utf-8", errors="replace")
    assert _not_converted(convert(tac, product=_product(tac)), tac) == []


def test_wmo_examples_hold_every_product() -> None:
    assert {_product(path.read_text(encoding="utf-8", errors="replace")) for path in OFFICIAL} == {*KINDS.values()}


def test_complete_report() -> None:
    result = convert(METAR, product="METAR")
    assert result.ok
    assert result.complete


def test_remarks_of_a_metar_are_not_a_loss() -> None:
    """The international report has no remarks, and REMARKS_EXCLUDED says so."""
    result = convert(METAR.replace("=", " RMK SLP123 XYZ="), product="METAR")
    assert "REMARKS_EXCLUDED" in {issue.code for issue in result.issues}
    assert result.complete


@pytest.mark.parametrize(
    ("product", "tac", "lost"),
    [
        ("METAR", METAR.replace("NOSIG", "NOISG"), ["NOISG"]),
        ("TAF", "TAF TTPP 111800Z 1200/1224 09012KT 9999 FEW022 EMPO 1206/1210 SHRA=", ["EMPO"]),
    ],
)
def test_mistyped_group_is_named(product: str, tac: str, lost: list[str]) -> None:
    result = convert(tac, product=product)
    assert result.ok
    assert not result.complete
    assert _not_converted(result, tac) == lost


@pytest.mark.parametrize(
    ("product", "tac", "element", "lost"),
    [
        ("METAR", METAR, r"<iwxxm:qnh .*?</iwxxm:qnh>", ["Q1013"]),
        ("METAR", METAR, r"<iwxxm:cloud>.*?</iwxxm:cloud>", ["FEW022"]),
        ("VAA", VAA, r"<iwxxm:informationSource>.*?</iwxxm:informationSource>", ["HIMAWARI", "9"]),
        ("TCA", TCA, r"<iwxxm:centralPressure .*?</iwxxm:centralPressure>", ["965HPA"]),
    ],
)
def test_value_that_the_writer_drops_is_named(product: str, tac: str, element: str, lost: list[str]) -> None:
    """The parser read the value, so only a look at the finished document finds this."""
    xml = convert(tac, product=product).xml or ""
    assert lost_words(tac, product, xml) == []
    broken, count = re.subn(element, "", xml, count=1, flags=re.DOTALL)
    assert count == 1
    assert [word.group() for word in lost_words(tac, product, broken)] == lost


def test_text_that_another_issue_names_gets_no_second_warning() -> None:
    issues = [
        ConvertIssue(severity="warning", code="TAC_TEXT_LEFT_OUT", message="x", start=4, end=8),
        ConvertIssue(severity="warning", code="VAA_LINE_UNREADABLE", message='line "QUOTED-9" was left out'),
        ConvertIssue(severity="warning", code="PARTIAL_DECODE", message='"LOST"', start=0, end=40),
    ]
    append_lost_group_issues(
        tac="TAF XXXX QUOTED-9 LOST AWAY KEPT GONE", product_u="TAF", xml="<a>KEPT</a>", issues=issues
    )
    assert [issue.message for issue in issues[3:]] == [
        'TAF text "LOST AWAY" is not in the IWXXM.',
        'TAF text "GONE" is not in the IWXXM.',
    ]
    assert {issue.code for issue in issues[3:]} <= INCOMPLETE_CODES


TIMES = "<a>2026-12-11T18:00:00Z</a><b>2026-12-12T00:00:00Z</b><c>2026-12-11T21:30:00Z</c>"


@pytest.mark.parametrize(
    ("word", "xml"),
    [
        ("09012G25KT", "<a>90</a><b>12</b><c>25</c>"),
        ("VRB02KT", "<b>2</b>"),
        ("350V030", "<a>350</a><b>30</b>"),
        ("310/15KT", "<a>310</a><b>15</b>"),
        ("111800Z", TIMES),
        ("11/1800Z", TIMES),
        ("20261211/1800Z", TIMES),
        ("1800Z", TIMES),
        ("111800/120000", TIMES),
        ("1118/1200", TIMES),
        ("1118/1124", TIMES),
        ("1800/2130", TIMES),
        ("1800-2130Z", TIMES),
        ("FM111800", TIMES),
        ("TL2130", TIMES),
        ("TL2400", TIMES),
        ("TXM02/1118Z", "<t>-2</t>" + TIMES),
        ("M02/M05", "<a>-2</a><b>-5</b>"),
        ("02///", "<a>2</a>"),
        ("9999", "<a>10000</a>"),
        ("0000", "<a>0</a>"),
        ("1200NE", "<a>1200</a><b>45</b>"),
        ("0800", "<a>800</a>"),
        ("1/2SM", "<a>805</a>"),
        ("1 1/2SM", "<a>2414</a>"),
        ("10SM", "<a>10000</a>"),
        ("R27/0800V1200U", "<d>27</d><a>800</a><b>1200</b><t>UPWARD</t>"),
        ("R27L/2600FT/N", "<d>27L</d><a>792</a><t>NO_CHANGE</t>"),
        ("RESN", '<a href="http://codes.wmo.int/49-2/AerodromeRecentWeather/SN"/>'),
        ("BKN015CB", "<a>BKN</a><b>1500</b><c>CB</c>"),
        ("Q0998", "<a>998</a>"),
        ("A2992", "<a>1013</a>"),
        ("A2992", "<a>29.92</a>"),
        ("W15/S4", "<a>15</a><b>4</b>"),
        ("WM01/H12", "<a>-1</a><b>1.2</b>"),
        ("N5030", "<a>50.5 10</a>"),
        ("W07306", "<a>10 -73.1</a>"),
        ("E180", "<a>10 -180</a>"),
        ("FL250/370", "<a>250</a><b>370</b>"),
        ("SFC/9000FT", "<s>SFC</s><a>9000</a>"),
        ("180NM", "<a>333360</a>"),
        ("965HPA", "<a>965</a>"),
        ("WS020/24045KT", "<a>2000</a><b>240</b><c>45</c>"),
        ("PROB30", "<a>PROBABILITY_30</a>"),
        ("NNE", "<a>22.5</a>"),
        ("N", "<a>360</a>"),
        ("0042", "<a>42</a>"),
        ("A&B", "<a>A&amp;B</a>"),
    ],
)
def test_group_is_found_by_its_value(word: str, xml: str) -> None:
    assert lost_words(f"TAF {word}", "TAF", xml) == []
    assert "".join(found.group() for found in lost_words(f"TAF {word}", "TAF", "<a>7777</a>")) != ""


@pytest.mark.parametrize("word", ["/////KT", "//////", "RE//", "AND"])
def test_group_with_no_value_is_not_a_loss(word: str) -> None:
    assert lost_words(f"TAF {word}", "TAF", "<a>7777</a>") == []


def test_second_equal_group_needs_a_second_value() -> None:
    tac = "TAF BECMG BKN015 BECMG BKN015"
    once = "<c>BECOMING</c><a>BKN</a><b>1500</b>"
    assert [word.start() for word in lost_words(tac, "TAF", once)] == [17, 23]
    assert lost_words(tac, "TAF", once * 2) == []


def test_hazard_that_a_later_part_names_again() -> None:
    tac = "AIRMET MOD TURB AND MOD TURB"
    assert lost_words(tac, "AIRMET", "<a>MOD_TURB</a>") == []
    assert [word.group() for word in lost_words(tac, "AIRMET", "<a>MOD_ICE</a>")] == ["TURB", "TURB"]


def test_flight_level_with_a_space() -> None:
    assert lost_words("SIGMET TOP FL 450", "SIGMET", "<a>450</a>") == []


def test_mov_between_two_points_is_their_middle() -> None:
    assert lost_words("SIGMET MOV W-NW", "SIGMET", "<a>292.5</a>") == []


@pytest.mark.parametrize("area", ["FROM 30SW QQQ-20N QQX", "FROM GCK-FTI"])
def test_area_that_the_document_does_not_hold(area: str) -> None:
    """An unknown navigation aid has no place to compare, and a known one must be in the document."""
    assert lost_words(f"SIGMET {area}", "SIGMET", "<a>7777</a>")


def test_exercise_status_is_not_operational() -> None:
    result = convert(TCA.replace("TC ADVISORY\n", "TC ADVISORY\nSTATUS: EXER\n"), product="TCA")
    assert result.xml is not None
    assert 'permissibleUsage="NON-OPERATIONAL" permissibleUsageReason="EXERCISE"' in result.xml
    assert result.complete


def test_failed_conversion_is_not_complete() -> None:
    result = convert("METAR", product="METAR")
    assert not result.complete
