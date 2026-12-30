"""TC-VAL-STRICT-015 and 016: no VAA or TCA line is dropped without a warning.

- 015: values in real centre forms (``+6HR:``, feet, knots, ``NOT AVBL``,
  ``EST VA``, no ``Z``) reach the IWXXM, which passes XSD and Schematron.
- 016: text that cannot be read gives a ``VAA_LINE_UNREADABLE`` or
  ``TCA_LINE_UNREADABLE`` error that quotes it.

Spec: docs/test-plan.csv TC-VAL-STRICT-015 and 016.
[Corpus: product §F26] [Corpus: product §F27] [Corpus: domain] [Corpus: tests]
"""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Any

import pytest

from tac2iwxxm import ConvertResult, convert

sys.path.insert(0, str(Path(__file__).parent / "fixtures"))

from advisory_line_helpers import (
    ELEVATION,
    FCST_STATUS,
    FCST_TIME,
    FCST_WIND,
    NEXT,
    NIL,
    OBSERVED,
    RING,
    TCA,
    VAA,
    WMO,
    line_warnings,
    product_of,
    read_tac,
    run_convert,
    validation_errors,
    with_line,
    xpath_text,
)

# --- 015: the four reported advisories, and the forms they use -----------------


def test_tc_val_strict_015_washington_fuego() -> None:
    result, root = run_convert(read_tac("vaa_washington_fuego"))
    assert line_warnings(result) == []
    assert validation_errors(result.xml or "") == []
    assert xpath_text(root, f"{ELEVATION}/text()") == ["12346"]
    assert xpath_text(root, f"{ELEVATION}/@uom") == ["[ft_i]"]
    assert xpath_text(root, f"{OBSERVED}/@isEstimated") == ["true"]
    assert xpath_text(root, f"{OBSERVED}/iwxxm:phenomenonTime//gml:timePosition/text()") == ["2026-09-23T15:20:00Z"]
    assert xpath_text(root, f"{OBSERVED}//iwxxm:speedOfMotion/text()") == ["5"]
    assert xpath_text(root, FCST_STATUS) == ["PROVIDED"] * 3
    assert xpath_text(root, FCST_TIME) == ["2026-09-23T21:30:00Z", "2026-09-24T03:30:00Z", "2026-09-24T09:30:00Z"]
    assert len(xpath_text(root, "//iwxxm:forecast//gml:posList/text()")) == 3
    assert xpath_text(root, f"{NEXT}//gml:timePosition/@indeterminatePosition") == ["before"]


def test_tc_val_strict_015_anchorage_chikurachki() -> None:
    result, root = run_convert(read_tac("vaa_anchorage_chikurachki"))
    assert validation_errors(result.xml or "") == []
    assert xpath_text(root, "//metce:Volcano/metce:name/text()") == ["CHIKURACHKI 290360"]
    # N5019 E155027 has tenths on the longitude only: the TAC is defective, so nothing is guessed.
    assert xpath_text(root, "//metce:position/@nilReason") == [f"{NIL}missing"]
    assert [issue.message for issue in line_warnings(result)] == [
        'VAA line PSN: "N5019 E155027" could not be read and was left out of the IWXXM.'
    ]
    assert xpath_text(root, f"{ELEVATION}/text()") == ["5842"]
    assert xpath_text(root, "//iwxxm:eruptionDetails/@nilReason") == [f"{NIL}missing"]
    assert xpath_text(root, f"{OBSERVED}/@status") == ["NOT_IDENTIFIABLE"]
    assert xpath_text(root, f"{OBSERVED}/iwxxm:phenomenonTime/@nilReason") == [f"{NIL}missing"]
    assert xpath_text(root, FCST_STATUS) == ["NOT_PROVIDED"] * 3
    assert xpath_text(root, f"{NEXT}/@nilReason") == [f"{NIL}inapplicable"]


def test_tc_val_strict_015_montreal_cobb_segment() -> None:
    result, root = run_convert(read_tac("vaa_montreal_cobb_segment"))
    assert line_warnings(result) == []
    assert validation_errors(result.xml or "") == []
    # The volcano is under water: the sign is part of the value.
    assert xpath_text(root, f"{ELEVATION}/text()") == ["-2100"]
    assert xpath_text(root, f"{OBSERVED}/@status") == ["NOT_AVAILABLE"]
    assert xpath_text(root, FCST_STATUS) == ["NOT_AVAILABLE"] * 3
    # No time in the line: observation time plus the hours of the label.
    assert xpath_text(root, FCST_TIME) == ["2026-09-16T08:13:00Z", "2026-09-16T14:13:00Z", "2026-09-16T20:13:00Z"]
    assert xpath_text(root, f"{NEXT}/@nilReason") == [f"{NIL}inapplicable"]


def test_tc_val_strict_015_darwin_narelle() -> None:
    result, root = run_convert(read_tac("tca_darwin_narelle"))
    assert line_warnings(result) == []
    assert validation_errors(result.xml or "") == []
    observed = "//iwxxm:TropicalCycloneObservedConditions/iwxxm:maximumSurfaceWindSpeed"
    assert xpath_text(root, f"{observed}/text()") == ["40"]
    assert xpath_text(root, f"{observed}/@uom") == ["[kn_i]"]
    assert xpath_text(root, "//iwxxm:movementDirection/text()") == ["247.5"]
    assert xpath_text(root, FCST_TIME) == [
        "2026-03-22T06:00:00Z",
        "2026-03-22T12:00:00Z",
        "2026-03-22T18:00:00Z",
        "2026-03-23T00:00:00Z",
    ]
    assert xpath_text(root, "//iwxxm:forecast//gml:pos/text()") == [
        "-14.1 133.5",
        "-14.00 132.4",
        "-14.2 131.00",
        "-14.4 129.8",
    ]
    assert xpath_text(root, f"{FCST_WIND}/text()") == ["30"] * 4
    assert xpath_text(root, f"{FCST_WIND}/@uom") == ["[kn_i]"] * 4


def test_tc_val_strict_015_labels_split_over_two_lines() -> None:
    result, root = run_convert(read_tac("tca_reunion_juluka"))
    assert line_warnings(result) == []
    assert validation_errors(result.xml or "") == []
    assert len(xpath_text(root, "//iwxxm:forecast//gml:pos/text()")) == 4
    assert xpath_text(root, f"{FCST_WIND}/text()") == ["30", "30", "35", "40"]


# --- 015: WMO translation examples ---------------------------------------------


def _wmo(path: str) -> tuple[ConvertResult, Any]:
    tac = (WMO / path).read_text(encoding="utf-8")
    result, root = run_convert(tac)
    assert validation_errors(result.xml or "") == []
    return result, root


def test_tc_val_strict_015_wmo_time_from_observation() -> None:
    _, root = _wmo("volcanic-ash-advisory/FVFE01RJTD-1720.tac")
    assert xpath_text(root, FCST_STATUS) == ["PROVIDED", "PROVIDED", "NO_VOLCANIC_ASH_EXPECTED"]
    assert xpath_text(root, FCST_TIME)[-1] == "2018-06-02T10:50:00Z"


def test_tc_val_strict_015_wmo_not_identifiable_with_winds() -> None:
    _, root = _wmo("volcanic-ash-advisory/FVAG01SABM-1600.tac")
    assert xpath_text(root, f"{OBSERVED}/@status") == ["NOT_IDENTIFIABLE"]
    assert xpath_text(root, "//iwxxm:wind//aixm:upperLimit/text()") == ["100", "140", "180"]
    assert xpath_text(root, "//iwxxm:windDirection/text()") == ["310", "290", "280"]
    assert xpath_text(root, "//iwxxm:windSpeed/text()") == ["15", "30", "35"]
    assert xpath_text(root, FCST_STATUS) == ["NOT_AVAILABLE"] * 3
    assert xpath_text(root, f"{ELEVATION}/text()") == ["10538"]


def test_tc_val_strict_015_wmo_dissipated_cyclone() -> None:
    result, root = _wmo("tropical-cyclone-advisory/FKNT23KNHC-1458.tac")
    assert line_warnings(result) == []
    assert xpath_text(root, "//iwxxm:forecast//iwxxm:tropicalCyclonePosition/@nilReason") == [f"{NIL}inapplicable"] * 4
    assert xpath_text(root, f"{FCST_WIND}/@nilReason") == [f"{NIL}nothingOfOperationalSignificance"] * 4


def test_tc_val_strict_016_wmo_speed_range_is_quoted() -> None:
    """The IWXXM motion holds one speed, so a range is written by its first value with a warning."""
    result, root = _wmo("volcanic-ash-advisory/FVXX23KNES-1922.tac")
    assert len(xpath_text(root, "//iwxxm:forecast//gml:posList/text()")) == 6
    assert any("MOV NE 15-20KT" in issue.message for issue in line_warnings(result))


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
    result, root = run_convert(with_line(VAA, label, line))
    assert xpath_text(root, path) == expected
    assert line_warnings(result) == []
    assert validation_errors(result.xml or "") == []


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
    result, root = run_convert(with_line(TCA, label, line))
    assert xpath_text(root, path) == expected
    assert line_warnings(result) == []
    assert validation_errors(result.xml or "") == []


@pytest.mark.parametrize(
    ("issued", "day", "expected"),
    [
        ("20240930/2300Z", "01/0500Z", "2024-10-01T05:00:00Z"),
        ("20241231/2300Z", "01/0500Z", "2025-01-01T05:00:00Z"),
        ("20240301/0100Z", "29/2300Z", "2024-02-29T23:00:00Z"),
    ],
)
def test_tc_val_strict_015_forecast_day_in_the_nearest_month(issued: str, day: str, expected: str) -> None:
    tac = with_line(with_line(VAA, "DTG", f"DTG: {issued}"), "FCST VA CLD +6 HR", f"FCST VA CLD +6 HR: {day} NO VA EXP")
    _, root = run_convert(tac)
    assert xpath_text(root, FCST_TIME) == [expected]


def test_tc_val_strict_015_forecast_without_any_time() -> None:
    """No observation time to count from: the forecast time is nil and a cloud gives a warning."""
    tac = with_line(VAA, "OBS VA DTG", "OBS VA DTG: NOT PROVIDED")
    result, root = run_convert(with_line(tac, "FCST VA CLD +6 HR", "FCST VA CLD +6 HR: NOT PROVIDED"))
    assert xpath_text(root, "//iwxxm:forecast//iwxxm:phenomenonTime/@nilReason") == [f"{NIL}missing"]
    assert line_warnings(result) == []
    result, root = run_convert(with_line(tac, "FCST VA CLD +6 HR", f"FCST VA CLD +6 HR: {RING}"))
    assert xpath_text(root, FCST_STATUS) == ["PROVIDED"]
    assert ['"+6 HR"' in issue.message for issue in line_warnings(result)] == [True]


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
        (TCA, "FCST PSN +6 HR", "FCST PSN +6 HR: 31/0000Z N2748 W07424 NEAR COAST", "N2748 W07424 NEAR COAST"),
        (TCA, "FCST MAX WIND +6 HR", "FCST MAX WIND +6 HR: STRONG", "STRONG"),
    ],
)
def test_tc_val_strict_016_unreadable_text_is_quoted(tac: str, label: str, line: str, quoted: str) -> None:
    changed = tac.replace("ADVISORY\n", f"ADVISORY\n{line}\n", 1) if label == "STATUS" else with_line(tac, label, line)
    notes = line_warnings(convert(changed, product=product_of(tac)))
    assert notes
    assert all(note.severity == "error" for note in notes)
    (note,) = [note for note in notes if quoted in note.message]
    assert note.start is not None
    assert note.end is not None
    assert quoted in changed[note.start : note.end]


def test_tc_val_strict_016_typed_intensity_change_is_a_warning() -> None:
    """A word that is not listed is no unreadable line; the schema has no place for it (D-048)."""
    result = convert(with_line(TCA, "INTST CHANGE", "INTST CHANGE: SLW WKN"), product="TCA")
    (note,) = result.issues
    assert (result.ok, note.severity, note.code) == (True, "warning", "TRANSLATION_FAILED")
    assert '"SLW WKN"' in note.message


def test_tc_val_strict_016_label_without_a_value() -> None:
    (note,) = line_warnings(run_convert(with_line(VAA, "NXT ADVISORY", "NXT ADVISORY:"))[0])
    assert note.message == "VAA line NXT ADVISORY: has no value that can be read."
    assert note.location == "nxt advisory"


@pytest.mark.parametrize("status", ["TEST", "EXER"])
def test_tc_val_strict_016_no_warning_for_a_complete_advisory(status: str) -> None:
    for tac in (VAA, TCA):
        assert line_warnings(run_convert(tac)[0]) == []
        assert line_warnings(run_convert(tac.replace("ADVISORY\n", f"ADVISORY\nSTATUS: {status}\n", 1))[0]) == []


def test_tc_val_strict_016_remarks_are_kept_whole() -> None:
    """Remarks are free text: a word with a colon, or a forecast phrase, is not a new line of the template."""
    remarks = "RMK: SEE NOTE: FCST CHANGES\nFCST VA CLD +6 HR LOW CONFIDENCE\nPSN: APPROX"
    result, root = run_convert(with_line(VAA, "RMK", remarks))
    assert xpath_text(root, "//iwxxm:remarks/text()") == [" ".join(remarks.removeprefix("RMK: ").split())]
    assert xpath_text(root, FCST_STATUS) == ["NO_VOLCANIC_ASH_EXPECTED"]
    assert line_warnings(result) == []
