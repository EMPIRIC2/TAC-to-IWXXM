"""TC-VAL-STRICT-015..018: no VAA or TCA line is dropped without a warning.

- 015: values in real centre forms (``+6HR:``, feet, knots, ``NOT AVBL``,
  ``EST VA``, no ``Z``) reach the IWXXM, which passes XSD and Schematron.
- 016: text that cannot be read gives a ``VAA_LINE_UNREADABLE`` or
  ``TCA_LINE_UNREADABLE`` warning that quotes it.
- 017: every advisory in the repo test data passes, or has a stated reason.
- 018: a forecast line gives a forecast element or a warning, however it is written.

Spec: docs/test-plan.csv TC-VAL-STRICT-015..018.
[Corpus: product §F26] [Corpus: product §F27] [Corpus: domain] [Corpus: tests]
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

import pytest
import yaml
from iwxxm_validate import validate_iwxxm
from lxml import etree

from tac2iwxxm import ConvertIssue, ConvertResult, convert

REPO_ROOT = Path(__file__).resolve().parents[3]
FIXTURES = Path(__file__).parent / "fixtures"
WMO = REPO_ROOT / "vendor" / "schemas" / "iwxxm-translation" / "Amd79-80-2023"
NS = {
    "iwxxm": "http://icao.int/iwxxm/2025-2",
    "gml": "http://www.opengis.net/gml/3.2",
    "metce": "http://def.wmo.int/metce/2013",
    "aixm": "http://www.aixm.aero/schema/5.1.1",
    "xsi": "http://www.w3.org/2001/XMLSchema-instance",
}
NIL = "http://codes.wmo.int/common/nil/"
CODES = {"VAA_LINE_UNREADABLE", "TCA_LINE_UNREADABLE"}

RING = "SFC/FL150 N5001 E15501 - N5101 E15501 - N5101 E15601 - N5001 E15501"

VAA = """VA ADVISORY
DTG: 20240923/0130Z
VAAC: TOKYO
VOLCANO: BEZYMIANNY 300250
PSN: N5558 E16036
AREA: RUSSIA
SOURCE ELEV: 2882M AMSL
ADVISORY NR: 2024/93
INFO SOURCE: HIMAWARI-9
ERUPTION DETAILS: NIL
OBS VA DTG: 23/0120Z
OBS VA CLD: SFC/FL200 N5600 E16000 - N5700 E16000 - N5700 E16100 - N5600 E16000 MOV E 10KT
FCST VA CLD +6 HR: 23/0720Z NO VA EXP
RMK: NIL
NXT ADVISORY: NO FURTHER ADVISORIES="""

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
FCST PSN +6 HR: 26/0000Z N2748 W07424
FCST MAX WIND +6 HR: 22MPS
RMK: NIL
NXT MSG: 20040925/2000Z="""


def _tac(name: str) -> str:
    return (FIXTURES / "advisory_lines" / f"{name}.tac").read_text(encoding="utf-8")


def _product(tac: str) -> str:
    return "vaa" if "VA ADVISORY" in tac else "tca"


def _with(tac: str, label: str, line: str) -> str:
    """Replace the one line that starts with ``label``."""
    out, count = re.subn(rf"(?m)^{re.escape(label)}:.*$", lambda _: line, tac)
    assert count == 1, label
    return out


def _run(tac: str) -> tuple[ConvertResult, Any]:
    result = convert(tac, product=_product(tac))
    assert result.ok, result.issues
    assert result.xml
    return result, etree.fromstring(result.xml.encode())


def _warnings(result: ConvertResult) -> list[ConvertIssue]:
    return [issue for issue in result.issues if issue.code in CODES]


def _errors(xml: str) -> list[str]:
    """XSD and Schematron errors."""
    return [issue.message for issue in validate_iwxxm(xml, iwxxm_version="2025-2").issues if issue.severity == "error"]


def _text(root: Any, path: str) -> list[str]:
    return [str(value) for value in root.xpath(path, namespaces=NS)]


FCST_STATUS = "//iwxxm:VolcanicAshForecastConditions/@status"
FCST_TIME = "//iwxxm:forecast//iwxxm:phenomenonTime//gml:timePosition/text()"
FCST_WIND = "//iwxxm:forecast//iwxxm:maximumSurfaceWindSpeed"
OBSERVED = "//iwxxm:VolcanicAshObservedOrEstimatedConditions"
ELEVATION = "//iwxxm:sourceElevationAMSL"
NEXT = "//iwxxm:nextAdvisoryTime"


# --- 015: the four reported advisories, and the forms they use -----------------


def test_tc_val_strict_015_washington_fuego() -> None:
    result, root = _run(_tac("vaa_washington_fuego"))
    assert _warnings(result) == []
    assert _errors(result.xml or "") == []
    assert _text(root, f"{ELEVATION}/text()") == ["12346"]
    assert _text(root, f"{ELEVATION}/@uom") == ["[ft_i]"]
    assert _text(root, f"{OBSERVED}/@isEstimated") == ["true"]
    assert _text(root, f"{OBSERVED}/iwxxm:phenomenonTime//gml:timePosition/text()") == ["2026-09-23T15:20:00Z"]
    assert _text(root, f"{OBSERVED}//iwxxm:speedOfMotion/text()") == ["5"]
    assert _text(root, FCST_STATUS) == ["PROVIDED"] * 3
    assert _text(root, FCST_TIME) == ["2026-09-23T21:30:00Z", "2026-09-24T03:30:00Z", "2026-09-24T09:30:00Z"]
    assert len(_text(root, "//iwxxm:forecast//gml:posList/text()")) == 3
    assert _text(root, f"{NEXT}//gml:timePosition/@indeterminatePosition") == ["before"]


def test_tc_val_strict_015_anchorage_chikurachki() -> None:
    result, root = _run(_tac("vaa_anchorage_chikurachki"))
    assert _errors(result.xml or "") == []
    assert _text(root, "//metce:Volcano/metce:name/text()") == ["CHIKURACHKI 290360"]
    # N5019 E155027 has tenths on the longitude only: the TAC is defective, so nothing is guessed.
    assert _text(root, "//metce:position/@nilReason") == [f"{NIL}missing"]
    assert [issue.message for issue in _warnings(result)] == [
        'VAA line PSN: "N5019 E155027" could not be read and was left out of the IWXXM.'
    ]
    assert _text(root, f"{ELEVATION}/text()") == ["5842"]
    assert _text(root, "//iwxxm:eruptionDetails/@nilReason") == [f"{NIL}missing"]
    assert _text(root, f"{OBSERVED}/@status") == ["NOT_IDENTIFIABLE"]
    assert _text(root, f"{OBSERVED}/iwxxm:phenomenonTime/@nilReason") == [f"{NIL}missing"]
    assert _text(root, FCST_STATUS) == ["NOT_PROVIDED"] * 3
    assert _text(root, f"{NEXT}/@nilReason") == [f"{NIL}inapplicable"]


def test_tc_val_strict_015_montreal_cobb_segment() -> None:
    result, root = _run(_tac("vaa_montreal_cobb_segment"))
    assert _warnings(result) == []
    assert _errors(result.xml or "") == []
    # The volcano is under water: the sign is part of the value.
    assert _text(root, f"{ELEVATION}/text()") == ["-2100"]
    assert _text(root, f"{OBSERVED}/@status") == ["NOT_AVAILABLE"]
    assert _text(root, FCST_STATUS) == ["NOT_AVAILABLE"] * 3
    # No time in the line: observation time plus the hours of the label.
    assert _text(root, FCST_TIME) == ["2026-09-16T08:13:00Z", "2026-09-16T14:13:00Z", "2026-09-16T20:13:00Z"]
    assert _text(root, f"{NEXT}/@nilReason") == [f"{NIL}inapplicable"]


def test_tc_val_strict_015_darwin_narelle() -> None:
    result, root = _run(_tac("tca_darwin_narelle"))
    assert _warnings(result) == []
    assert _errors(result.xml or "") == []
    observed = "//iwxxm:TropicalCycloneObservedConditions/iwxxm:maximumSurfaceWindSpeed"
    assert _text(root, f"{observed}/text()") == ["40"]
    assert _text(root, f"{observed}/@uom") == ["[kn_i]"]
    assert _text(root, "//iwxxm:movementDirection/text()") == ["247.5"]
    assert _text(root, FCST_TIME) == [
        "2026-03-22T06:00:00Z",
        "2026-03-22T12:00:00Z",
        "2026-03-22T18:00:00Z",
        "2026-03-23T00:00:00Z",
    ]
    assert _text(root, "//iwxxm:forecast//gml:pos/text()") == [
        "-14.1 133.5",
        "-14.00 132.4",
        "-14.2 131.00",
        "-14.4 129.8",
    ]
    assert _text(root, f"{FCST_WIND}/text()") == ["30"] * 4
    assert _text(root, f"{FCST_WIND}/@uom") == ["[kn_i]"] * 4


def test_tc_val_strict_015_labels_split_over_two_lines() -> None:
    result, root = _run(_tac("tca_reunion_juluka"))
    assert _warnings(result) == []
    assert _errors(result.xml or "") == []
    assert len(_text(root, "//iwxxm:forecast//gml:pos/text()")) == 4
    assert _text(root, f"{FCST_WIND}/text()") == ["30", "30", "35", "40"]


# --- 015: WMO translation examples ---------------------------------------------


def _wmo(path: str) -> tuple[ConvertResult, Any]:
    tac = (WMO / path).read_text(encoding="utf-8")
    result, root = _run(tac)
    assert _errors(result.xml or "") == []
    return result, root


def test_tc_val_strict_015_wmo_time_from_observation() -> None:
    _, root = _wmo("volcanic-ash-advisory/FVFE01RJTD-1720.tac")
    assert _text(root, FCST_STATUS) == ["PROVIDED", "PROVIDED", "NO_VOLCANIC_ASH_EXPECTED"]
    assert _text(root, FCST_TIME)[-1] == "2018-06-02T10:50:00Z"


def test_tc_val_strict_015_wmo_not_identifiable_with_winds() -> None:
    _, root = _wmo("volcanic-ash-advisory/FVAG01SABM-1600.tac")
    assert _text(root, f"{OBSERVED}/@status") == ["NOT_IDENTIFIABLE"]
    assert _text(root, "//iwxxm:wind//aixm:upperLimit/text()") == ["100", "140", "180"]
    assert _text(root, "//iwxxm:windDirection/text()") == ["310", "290", "280"]
    assert _text(root, "//iwxxm:windSpeed/text()") == ["15", "30", "35"]
    assert _text(root, FCST_STATUS) == ["NOT_AVAILABLE"] * 3
    assert _text(root, f"{ELEVATION}/text()") == ["10538"]


def test_tc_val_strict_015_wmo_dissipated_cyclone() -> None:
    result, root = _wmo("tropical-cyclone-advisory/FKNT23KNHC-1458.tac")
    assert _warnings(result) == []
    assert _text(root, "//iwxxm:forecast//iwxxm:tropicalCyclonePosition/@nilReason") == [f"{NIL}inapplicable"] * 4
    assert _text(root, f"{FCST_WIND}/@nilReason") == [f"{NIL}nothingOfOperationalSignificance"] * 4


def test_tc_val_strict_016_wmo_speed_range_is_quoted() -> None:
    """The IWXXM motion holds one speed, so a range is written by its first value with a warning."""
    result, root = _wmo("volcanic-ash-advisory/FVXX23KNES-1922.tac")
    assert len(_text(root, "//iwxxm:forecast//gml:posList/text()")) == 6
    assert any("MOV NE 15-20KT" in issue.message for issue in _warnings(result))


# --- 015: single values --------------------------------------------------------


@pytest.mark.parametrize(
    ("label", "line", "path", "expected"),
    [
        ("SOURCE ELEV", "SUMMIT ELEV: 10538 FT (3212 M)", f"{ELEVATION}/text()", ["10538"]),
        ("SOURCE ELEV", "SOURCE ELEV: UNKNOWN", f"{ELEVATION}/@nilReason", [f"{NIL}unknown"]),
        ("PSN", "PSN: UNKNOWN", "//metce:position/@nilReason", [f"{NIL}unknown"]),
        ("ADVISORY NR", "ADVISORY NR: NOT PROVIDED", "//iwxxm:advisoryNumber/@nilReason", [f"{NIL}missing"]),
        ("OBS VA CLD", "OBS VA CLD: NOT PROVIDED", f"{OBSERVED}/@status", ["NOT_PROVIDED"]),
        (
            "OBS VA CLD",
            "OBS VA CLD: VA NOT IDENTIFIABLE FM SATELLITE DATA WIND SFC/FL100 VRB05MPS",
            "//iwxxm:WindObservedOrEstimated/@variableWindDirection",
            ["true"],
        ),
        ("FCST VA CLD +6 HR", f"FCST VA CLD +9HR: 23/1020Z {RING}", FCST_TIME, ["2024-09-23T10:20:00Z"]),
        ("FCST VA CLD +6 HR", f"FCST VA CLD +6 HR: {RING}", FCST_TIME, ["2024-09-23T07:20:00Z"]),
        ("FCST VA CLD +6 HR", f"fcst va cld + 6 hours: 23/0720Z {RING}", FCST_STATUS, ["PROVIDED"]),
        ("NXT ADVISORY", "NXT ADVISORY: 20240923/0730Z", f"{NEXT}//gml:timePosition/text()", ["2024-09-23T07:30:00Z"]),
    ],
)
def test_tc_val_strict_015_vaa_value_forms(label: str, line: str, path: str, expected: list[str]) -> None:
    result, root = _run(_with(VAA, label, line))
    assert _text(root, path) == expected
    assert _warnings(result) == []
    assert _errors(result.xml or "") == []


@pytest.mark.parametrize(
    ("label", "line", "path", "expected"),
    [
        ("MAX WIND", "MAX WIND: 65KT", "//iwxxm:observation//iwxxm:maximumSurfaceWindSpeed/@uom", ["[kn_i]"]),
        ("FCST MAX WIND +6 HR", "FCST MAX WIND +6HR: 65KT", f"{FCST_WIND}/text()", ["65"]),
        ("FCST MAX WIND +6 HR", "FCST MAX WIND +6 HR: NOT AVBL", f"{FCST_WIND}/@nilReason", [f"{NIL}missing"]),
        (
            "FCST PSN +6 HR",
            "FCST PSN +6 HR: 26/0000Z NOT AVBL",
            "//iwxxm:forecast//iwxxm:tropicalCyclonePosition/@nilReason",
            [f"{NIL}missing"],
        ),
        ("FCST PSN +6 HR", "FCST PSN +6HR: 26/0000 N2748 W07424", FCST_TIME, ["2004-09-26T00:00:00Z"]),
        ("NXT MSG", "NXT MSG: BFR 20040925/2000Z", f"{NEXT}//gml:timePosition/@indeterminatePosition", ["before"]),
        ("MOV", "MOV: STNR", "//iwxxm:movementDirection", []),
    ],
)
def test_tc_val_strict_015_tca_value_forms(label: str, line: str, path: str, expected: list[str]) -> None:
    result, root = _run(_with(TCA, label, line))
    assert _text(root, path) == expected
    assert _warnings(result) == []
    assert _errors(result.xml or "") == []


@pytest.mark.parametrize(
    ("issued", "day", "expected"),
    [
        ("20240930/2300Z", "01/0500Z", "2024-10-01T05:00:00Z"),
        ("20241231/2300Z", "01/0500Z", "2025-01-01T05:00:00Z"),
        ("20240301/0100Z", "29/2300Z", "2024-02-29T23:00:00Z"),
    ],
)
def test_tc_val_strict_015_forecast_day_in_the_nearest_month(issued: str, day: str, expected: str) -> None:
    tac = _with(_with(VAA, "DTG", f"DTG: {issued}"), "FCST VA CLD +6 HR", f"FCST VA CLD +6 HR: {day} NO VA EXP")
    _, root = _run(tac)
    assert _text(root, FCST_TIME) == [expected]


def test_tc_val_strict_015_forecast_without_any_time() -> None:
    """No observation time to count from: the forecast time is nil and a cloud gives a warning."""
    tac = _with(VAA, "OBS VA DTG", "OBS VA DTG: NOT PROVIDED")
    result, root = _run(_with(tac, "FCST VA CLD +6 HR", "FCST VA CLD +6 HR: NOT PROVIDED"))
    assert _text(root, "//iwxxm:forecast//iwxxm:phenomenonTime/@nilReason") == [f"{NIL}missing"]
    assert _warnings(result) == []
    result, root = _run(_with(tac, "FCST VA CLD +6 HR", f"FCST VA CLD +6 HR: {RING}"))
    assert _text(root, FCST_STATUS) == ["PROVIDED"]
    assert ['"+6 HR"' in issue.message for issue in _warnings(result)] == [True]


# --- 016: unreadable text is quoted --------------------------------------------


@pytest.mark.parametrize(
    ("tac", "label", "line", "quoted"),
    [
        (VAA, "STATUS", "STATUS: OPERATIONAL", "OPERATIONAL"),
        (VAA, "PSN", "PSN: NEAR THE COAST", "NEAR THE COAST"),
        (VAA, "PSN", "PSN: N5558 E16036 APPROX", "APPROX"),
        (VAA, "SOURCE ELEV", "SOURCE ELEV: ABOUT 2900M", "ABOUT 2900M"),
        (VAA, "OBS VA DTG", "OBS VA DTG: 23/0120Z OR LATER", "OR LATER"),
        (VAA, "OBS VA DTG", "OBS VA DTG: THIS MORNING", "THIS MORNING"),
        (VAA, "OBS VA DTG", "OBS VA DTG: 32/0120Z", "32/0120Z"),
        (VAA, "OBS VA CLD", "OBS VA CLD: DIFFUSE", "DIFFUSE"),
        (VAA, "OBS VA CLD", "OBS VA CLD: SFC/FL200 N5600 E16000 - N5700 E16000", "N5600 E16000 - N5700 E16000"),
        (VAA, "OBS VA CLD", "EST VA CLD: NOT AVBL", "23/0120Z"),
        (VAA, "NXT ADVISORY", "NXT ADVISORY: WHEN NEEDED", "WHEN NEEDED"),
        (VAA, "INFO SOURCE", "INFO SOURCE: HIMAWARI-9\nAVIATION COLOUR CODE: RED", "RED"),
        (VAA, "AREA", "AREA: RUSSIA\nAREA: KAMCHATKA", "KAMCHATKA"),
        (TCA, "OBS PSN", "OBS PSN: 25/1800Z NEAR BERMUDA", "25/1800Z NEAR BERMUDA"),
        (TCA, "OBS PSN", "OBS PSN: 25/1800Z N2706 W07306 PSN GOOD", "PSN GOOD"),
        (TCA, "MAX WIND", "MAX WIND: 22MPS GUST 30MPS", "22MPS GUST 30MPS"),
        (TCA, "C", "C: 965HPA EST", "EST"),
        (TCA, "C", "C: LOW", "LOW"),
        (TCA, "CB", "CB: WI N2706 W07306 - N2806 W07306 TOP FL500", "N2806 W07306"),
        (TCA, "MOV", "MOV: N SLW", "N SLW"),
        (TCA, "MOV", "MOV: STNR FOR 6HR", "FOR 6HR"),
        (TCA, "INTST CHANGE", "INTST CHANGE: SLW WKN", "SLW WKN"),
        (TCA, "FCST PSN +6 HR", "FCST PSN +6 HR: 31/0000Z N2748 W07424 NEAR COAST", "N2748 W07424 NEAR COAST"),
        (TCA, "FCST MAX WIND +6 HR", "FCST MAX WIND +6 HR: STRONG", "STRONG"),
    ],
)
def test_tc_val_strict_016_unreadable_text_is_quoted(tac: str, label: str, line: str, quoted: str) -> None:
    changed = tac.replace("ADVISORY\n", f"ADVISORY\n{line}\n", 1) if label == "STATUS" else _with(tac, label, line)
    notes = _warnings(convert(changed, product=_product(tac)))
    assert notes
    assert all(note.severity == "warning" for note in notes)
    (note,) = [note for note in notes if quoted in note.message]
    assert note.start is not None
    assert note.end is not None
    assert quoted in changed[note.start : note.end]


def test_tc_val_strict_016_label_without_a_value() -> None:
    (note,) = _warnings(_run(_with(VAA, "NXT ADVISORY", "NXT ADVISORY:"))[0])
    assert note.message == "VAA line NXT ADVISORY: has no value that can be read."
    assert note.location == "nxt advisory"


@pytest.mark.parametrize("status", ["TEST", "EXER"])
def test_tc_val_strict_016_no_warning_for_a_complete_advisory(status: str) -> None:
    for tac in (VAA, TCA):
        assert _warnings(_run(tac)[0]) == []
        assert _warnings(_run(tac.replace("ADVISORY\n", f"ADVISORY\nSTATUS: {status}\n", 1))[0]) == []


def test_tc_val_strict_016_remarks_are_kept_whole() -> None:
    """Remarks are free text: a word with a colon, or a forecast phrase, is not a new line of the template."""
    remarks = "RMK: SEE NOTE: FCST CHANGES\nFCST VA CLD +6 HR LOW CONFIDENCE\nPSN: APPROX"
    result, root = _run(_with(VAA, "RMK", remarks))
    assert _text(root, "//iwxxm:remarks/text()") == [" ".join(remarks.removeprefix("RMK: ").split())]
    assert _text(root, FCST_STATUS) == ["NO_VOLCANIC_ASH_EXPECTED"]
    assert _warnings(result) == []


# --- 017: every advisory in the repo test data ---------------------------------


def _strings(node: object) -> list[str]:
    if isinstance(node, str):
        return [node]
    children = node.values() if isinstance(node, dict) else node if isinstance(node, list) else []
    return [text for child in children for text in _strings(child)]


def _advisories() -> dict[str, str]:
    """Each different VAA and TCA in the quality matrices and the fixtures, by source."""
    found: dict[str, str] = {}
    matrices = REPO_ROOT / "tests" / "quality_matrices" / "testdata"
    for path in sorted(matrices.rglob("*.yml")):
        for case in yaml.safe_load(path.read_text(encoding="utf-8")).get("cases", []):
            for text in _strings(case):
                if re.search(r"(VA|TC) ADVISORY", text) and "DTG" in text and "<" not in text:
                    found.setdefault(text, f"{path.stem}/{case.get('bucket')}/{case.get('case_id')}")
    for path in sorted([*FIXTURES.rglob("*.tac"), *WMO.glob("*-advisory/FV*.tac"), *WMO.glob("*-advisory/FK*.tac")]):
        text = path.read_text(encoding="utf-8")
        if re.search(r"(VA|TC) ADVISORY", text):
            found.setdefault(text, path.stem)
    return {source: text for text, source in found.items()}


ADVISORIES = _advisories()


def _kept_as_failed(root: Any) -> bool:
    """A report with no DTG is not translated: its whole TAC is in translationFailedTAC."""
    return bool(root.xpath("/*/@translationFailedTAC"))


def test_tc_val_strict_017_the_corpus_is_found() -> None:
    assert len(ADVISORIES) > 120


@pytest.mark.parametrize("source", ADVISORIES)
def test_tc_val_strict_017_repo_advisory_passes_xsd_and_schematron(source: str) -> None:
    tac = ADVISORIES[source]
    result, root = _run(tac)
    errors = _errors(result.xml or "")
    if _product(tac) == "tca" and not _kept_as_failed(root) and not re.search(r"(?m)^MAX WIND", tac):
        # The TAC is defective: MAX WIND is mandatory and its IWXXM element cannot be nil.
        assert source.startswith("MISSING_MAX_WIND/sad/")
        assert errors
        assert all("maximumSurfaceWindSpeed" in error for error in errors)
        return
    assert errors == []


# --- 018: a forecast line is never dropped in silence --------------------------

FORECAST_LABEL = re.compile(
    r"FCST\s*(?:(?:VA|ASH) CLD|VA|PSN|MAX WIND)?\s*(?:\(?T?\+\s*\d+\s*(?:HOURS|HRS?|H)?\b\)?)?\s*:?\s*"
)
POINT = re.compile(r"([NS])(\d\d)(\d\d)(\d?) ([EW])(\d{3})(\d\d)(\d?)")
NO_VALUE = re.compile(r"NO VA EXP|NOT (?:AVBL|PROVIDED|AVAILABLE)|N/+ W/+|/+KT")


def _forecast_values(tac: str) -> list[str]:
    """Value of each forecast line, found without the converter's own code."""
    before_remarks = re.split(r"(?mi)^\s*RMK\b", tac)[0].upper()
    blocks = re.split(r"(?m)^\s*(?=FCST\b)", before_remarks)[1:]
    return [FORECAST_LABEL.sub("", " ".join(block.split()), count=1).rstrip("= ") for block in blocks]


def _lost(tac: str) -> list[str]:
    """Parts of forecast lines that are neither in a forecast element nor quoted by a warning."""
    result, root = _run(tac)
    if _kept_as_failed(root):
        return []
    notes = _warnings(result)
    quoted = " ".join(note.message for note in notes).upper()
    numbers: list[float] = []
    for node in root.xpath("//iwxxm:forecast//gml:posList|//iwxxm:forecast//gml:pos", namespaces=NS):
        numbers.extend(float(number) for number in node.text.split())
    points = list(zip(numbers[::2], numbers[1::2], strict=True))
    winds = _text(root, f"{FCST_WIND}/text()")
    times = " ".join(_text(root, FCST_TIME))
    said_nil = _text(root, "//iwxxm:forecast//@status[.!='PROVIDED']|//iwxxm:forecast//@nilReason")

    lost: list[str] = []
    for value in _forecast_values(tac):
        rest = value
        if when := re.match(r"\d\d/(\d\d)(\d\d)Z?", rest):
            rest = rest[when.end() :]
            if f"T{when[1]}:{when[2]}:00Z" not in times and when[0] not in quoted and rest.strip():
                lost.append(when[0])
        found = 0
        for point in POINT.finditer(rest):
            ns, lat_d, lat_m, lat_t, ew, lon_d, lon_m, lon_t = point.groups()
            lat = (int(lat_d) + int(f"{lat_m}{lat_t or 0}") / 600) * (-1 if ns == "S" else 1)
            lon = (int(lon_d) + int(f"{lon_m}{lon_t or 0}") / 600) * (-1 if ew == "W" else 1)
            found += 1
            if point[0] not in quoted and not any(abs(lat - y) < 0.06 and abs(lon - x) < 0.06 for y, x in points):
                lost.append(point[0])
        rest = POINT.sub(" ", rest)
        if wind := re.fullmatch(r"(\d+)\s*(?:KT|MPS)", rest.strip()):
            found += 1
            if str(int(wind[1])) not in winds and wind[0] not in quoted:
                lost.append(wind[0])
            rest = ""
        if phrase := NO_VALUE.search(rest):
            found += 1
            if not said_nil and phrase[0] not in quoted:
                lost.append(phrase[0])
            rest = rest.replace(phrase[0], " ")
        words = re.sub(r"\b(?:SFC/FL\d+|FL\d+/\d+)\b|(?<!\S)-(?!\S)", " ", rest).split() if found else rest.split()
        lost.extend(word for word in words if word not in quoted)
        if not found and not words and not notes:
            lost.append(f"empty line: {value}")
    return lost


@pytest.mark.parametrize("source", ADVISORIES)
def test_tc_val_strict_018_repo_forecast_lines(source: str) -> None:
    if "multi" in source:
        pytest.skip("two advisories in one file: the second is covered by its own test")
    assert _lost(ADVISORIES[source]) == []


@pytest.mark.parametrize("source", ["tca_multi_ahl", "vaa_multi_ahl"])
def test_tc_val_strict_018_second_advisory_is_reported(source: str) -> None:
    name = source.split("_", maxsplit=1)[0]
    tac = (FIXTURES / name / f"{source}.txt").read_text(encoding="utf-8")
    notes = _warnings(_run(tac)[0])
    assert {"dtg", "advisory nr"} <= {note.location for note in notes}


VAA_LABELS = [
    "FCST VA CLD +6 HR:",
    "FCST VA CLD +6HR:",
    "FCST VA CLD + 6 HR:",
    "FCST VA CLD +06 HRS:",
    "FCST VA CLD +6 HOURS:",
    "FCST VA CLD +6H:",
    "FCST VA CLD +6:",
    "FCST VA CLD +6 HR",
    "FCST VA CLD +3 HR:",
    "FCST VA CLD:",
    "FCST VA CLD",
    "FCST VA CLD\n+6 HR:",
    "FCST\nVA CLD +6 HR:",
    "FCST VA CLD (+6 HR):",
    "FCST VA CLD T+6:",
    "FCST VA +6 HR:",
    "FCST ASH CLD +6 HR:",
    "FCST:",
    "fcst va cld +6 hr:",
]
VAA_VALUES = [
    f"23/0720Z {RING}",
    f"23/0720 {RING}",
    RING,
    f"32/0720Z {RING}",
    f"23/0720Z {RING} MOV E 10KT",
    "23/0720Z NO VA EXP",
    "NO VA EXP",
    "23/0720Z NOT AVBL",
    "NOT PROVIDED",
    "23/0720Z NO ASH EXP",
    "23/0720Z FL200/300 N5001 E15501 - N5101 E15501",
    "23/0720Z",
    "UNKNOWN",
    "",
]
TCA_LABELS = [
    label.replace("VA CLD", "PSN") for label in VAA_LABELS if not label.startswith(("FCST VA +", "FCST ASH", "FCST:"))
]
TCA_VALUES = [
    "26/0000Z N2748 W07424",
    "26/0000 N2748 W07424",
    "N2748 W07424",
    "26/0000Z N27480 W074240",
    "26/0000Z N//// W/////",
    "26/0000Z NOT AVBL",
    "26/0000Z CTR DISSIPATED",
    "26/0000Z",
    "",
]
WIND_VALUES = ["22MPS", "45KT", "45 KT", "///KT", "NOT AVBL", "45KT GUST 60KT", "STRONG", ""]


@pytest.mark.parametrize("value", VAA_VALUES)
@pytest.mark.parametrize("label", VAA_LABELS)
def test_tc_val_strict_018_vaa_forecast_line_forms(label: str, value: str) -> None:
    tac = _with(VAA, "FCST VA CLD +6 HR", f"{label} {value}")
    assert _lost(tac) == []
    # Never read as part of the observation above it.
    assert len(_text(_run(tac)[1], "//iwxxm:observation//gml:posList")) == 1


@pytest.mark.parametrize("value", TCA_VALUES)
@pytest.mark.parametrize("label", TCA_LABELS)
def test_tc_val_strict_018_tca_position_line_forms(label: str, value: str) -> None:
    tac = _with(TCA, "FCST PSN +6 HR", f"{label} {value}").replace("FCST MAX WIND +6 HR: 22MPS\n", "")
    assert _lost(tac) == []


@pytest.mark.parametrize("value", WIND_VALUES)
@pytest.mark.parametrize("label", TCA_LABELS)
def test_tc_val_strict_018_tca_wind_line_forms(label: str, value: str) -> None:
    tac = _with(TCA, "FCST MAX WIND +6 HR", f"{label.replace('PSN', 'MAX WIND').replace('psn', 'max wind')} {value}")
    assert _lost(tac.replace("FCST PSN +6 HR: 26/0000Z N2748 W07424\n", "")) == []
