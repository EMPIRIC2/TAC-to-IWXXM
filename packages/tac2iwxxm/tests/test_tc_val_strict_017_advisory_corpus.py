"""TC-VAL-STRICT-017 and 018: every VAA and TCA in the test data, and every forecast line form.

- 017: every advisory in the repo test data passes, or has a stated reason.
- 018: a forecast line gives a forecast element or a warning, however it is written.

Spec: docs/test-plan.csv TC-VAL-STRICT-017 and 018.
[Corpus: product §F26] [Corpus: product §F27] [Corpus: domain] [Corpus: tests]
"""

from __future__ import annotations

import re
import sys
from pathlib import Path
from typing import Any

import pytest
import yaml

from tac2iwxxm import ConvertResult

sys.path.insert(0, str(Path(__file__).parent / "fixtures"))

from advisory_line_helpers import (
    FCST_TIME,
    FCST_WIND,
    FIXTURES,
    NS,
    REPO_ROOT,
    RING,
    TCA,
    VAA,
    WMO,
    line_warnings,
    product_of,
    run_convert,
    validation_errors,
    with_line,
    xpath_text,
)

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
    result, root = run_convert(tac)
    errors = validation_errors(result.xml or "")
    if product_of(tac) == "tca" and not _kept_as_failed(root) and not re.search(r"(?m)^MAX WIND", tac):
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


class _Written:
    """What a conversion wrote in its forecast elements, and what its warnings quote."""

    def __init__(self, result: ConvertResult, root: Any) -> None:
        notes = line_warnings(result)
        self.warned = bool(notes)
        self.quoted = " ".join(note.message for note in notes).upper()
        numbers: list[float] = []
        for node in root.xpath("//iwxxm:forecast//gml:posList|//iwxxm:forecast//gml:pos", namespaces=NS):
            numbers.extend(float(number) for number in node.text.split())
        self.points = list(zip(numbers[::2], numbers[1::2], strict=True))
        self.winds = xpath_text(root, f"{FCST_WIND}/text()")
        self.times = " ".join(xpath_text(root, FCST_TIME))
        self.nil = xpath_text(root, "//iwxxm:forecast//@status[.!='PROVIDED']|//iwxxm:forecast//@nilReason")

    def has_time(self, when: re.Match[str]) -> bool:
        return f"T{when[1]}:{when[2]}:00Z" in self.times or when[0] in self.quoted

    def has_point(self, point: re.Match[str]) -> bool:
        ns, lat_d, lat_m, lat_t, ew, lon_d, lon_m, lon_t = point.groups()
        lat = (int(lat_d) + int(f"{lat_m}{lat_t or 0}") / 600) * (-1 if ns == "S" else 1)
        lon = (int(lon_d) + int(f"{lon_m}{lon_t or 0}") / 600) * (-1 if ew == "W" else 1)
        return point[0] in self.quoted or any(abs(lat - y) < 0.06 and abs(lon - x) < 0.06 for y, x in self.points)

    def has_wind(self, wind: re.Match[str]) -> bool:
        return str(int(wind[1])) in self.winds or wind[0] in self.quoted

    def has_phrase(self, phrase: re.Match[str]) -> bool:
        return bool(self.nil) or phrase[0] in self.quoted


def _lost_parts(value: str, written: _Written) -> list[str]:
    """Parts of one forecast value that are neither written nor quoted."""
    lost: list[str] = []
    rest = value
    if when := re.match(r"\d\d/(\d\d)(\d\d)Z?", rest):
        rest = rest[when.end() :]
        # A time with nothing after it is covered by the "empty line" check.
        lost += [when[0]] if rest.strip() and not written.has_time(when) else []
    found = 0
    checks = (
        (POINT, written.has_point),
        (re.compile(r"^\s*(\d+)\s*(?:KT|MPS)\s*$"), written.has_wind),
        (NO_VALUE, written.has_phrase),
    )
    for pattern, is_kept in checks:
        matches = list(pattern.finditer(rest))
        found += len(matches)
        lost += [match[0] for match in matches if not is_kept(match)]
        rest = pattern.sub(" ", rest)
    if found:
        rest = re.sub(r"\b(?:SFC/FL\d+|FL\d+/\d+)\b|(?<!\S)-(?!\S)", " ", rest)
    words = rest.split()
    lost += [word for word in words if word not in written.quoted]
    if not found and not words and not written.warned:
        lost.append(f"empty line: {value}")
    return lost


def _lost(tac: str) -> list[str]:
    """Parts of forecast lines that are neither in a forecast element nor quoted by a warning."""
    result, root = run_convert(tac)
    if _kept_as_failed(root):
        return []
    written = _Written(result, root)
    return [part for value in _forecast_values(tac) for part in _lost_parts(value, written)]


@pytest.mark.parametrize("source", ADVISORIES)
def test_tc_val_strict_018_repo_forecast_lines(source: str) -> None:
    if "multi" in source:
        pytest.skip("two advisories in one file: the second is covered by its own test")
    assert _lost(ADVISORIES[source]) == []


@pytest.mark.parametrize("source", ["tca_multi_ahl", "vaa_multi_ahl"])
def test_tc_val_strict_018_second_advisory_is_reported(source: str) -> None:
    name = source.split("_", maxsplit=1)[0]
    tac = (FIXTURES / name / f"{source}.txt").read_text(encoding="utf-8")
    notes = line_warnings(run_convert(tac)[0])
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
    tac = with_line(VAA, "FCST VA CLD +6 HR", f"{label} {value}")
    assert _lost(tac) == []
    # Never read as part of the observation above it.
    assert len(xpath_text(run_convert(tac)[1], "//iwxxm:observation//gml:posList")) == 1


@pytest.mark.parametrize("value", TCA_VALUES)
@pytest.mark.parametrize("label", TCA_LABELS)
def test_tc_val_strict_018_tca_position_line_forms(label: str, value: str) -> None:
    tac = with_line(TCA, "FCST PSN +6 HR", f"{label} {value}").replace("FCST MAX WIND +6 HR: 22MPS\n", "")
    assert _lost(tac) == []


@pytest.mark.parametrize("value", WIND_VALUES)
@pytest.mark.parametrize("label", TCA_LABELS)
def test_tc_val_strict_018_tca_wind_line_forms(label: str, value: str) -> None:
    tac = with_line(
        TCA, "FCST MAX WIND +6 HR", f"{label.replace('PSN', 'MAX WIND').replace('psn', 'max wind')} {value}"
    )
    assert _lost(tac.replace("FCST PSN +6 HR: 26/0000Z N2748 W07424\n", "")) == []
