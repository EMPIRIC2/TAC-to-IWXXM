"""An intensity change that is not listed in a TCA stays as typed and gives a warning (TC-UFB-009).

[Corpus: domain] [Corpus: api §convert §lint-tac] [Corpus: tests TC-UFB-009]
"""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from src.api import app

CLIENT = TestClient(app)
REPO = Path(__file__).resolve().parents[4]
TCA = (REPO / "packages/tac2iwxxm/tests/fixtures/advisory_lines/tca_darwin_narelle.tac").read_text(encoding="utf-8")


def _post(path: str, body: dict[str, str]) -> dict[str, object]:
    response = CLIENT.post(f"/api/v1/{path}", json=body)
    assert response.status_code == 200, response.text[:300]
    return response.json()


def _marks(tac: str, issues: list[dict[str, object]]) -> list[tuple[object, object, str]]:
    return [
        (item["code"], item["severity"], tac[item["start"] : item["end"]])  # type: ignore[misc]
        for item in issues
        if item["severity"] != "info"
    ]


@pytest.mark.parametrize("value", ["XX", "SLW WKN"])
def test_ac42_typed_intensity_is_a_warning_on_that_value(value: str) -> None:
    """Convert writes a valid file, and that file holds the text of the report."""
    tac = TCA.replace("WKN", value, 1)
    lint = _post("lint-tac", {"tac": tac, "product": "tca"})
    marks = _marks(tac, lint["issues"])  # type: ignore[arg-type]
    assert ("VALUE_NOT_LISTED", "warning", value) in marks
    (report,) = _post("convert", {"tac": tac, "product": "tca"})["reports"]  # type: ignore[misc]
    found = marks + _marks(tac, report["issues"])
    assert {severity for _, severity, _ in found} == {"warning"}
    assert (lint["ok"], report["ok"], report["complete"]) == (True, True, False)
    assert "translationFailedTAC=" in report["iwxxm"]
    assert f"INTST CHANGE: {value}" in " ".join(report["iwxxm"].split())
    checked = _post("validate", {"iwxxm": report["iwxxm"]})
    assert (checked["ok"], checked["issues"]) == (True, [])


def test_typed_intensity_does_not_hide_an_error_in_another_line() -> None:
    """The line that cannot be read stays an error, and the typed value stays a warning."""
    tac = TCA.replace("WKN", "XX", 1).replace("988HPA", "LOW", 1)
    assert "C: LOW" in " ".join(tac.split())
    (report,) = _post("convert", {"tac": tac, "product": "tca"})["reports"]  # type: ignore[misc]
    marks = _marks(tac, report["issues"])
    assert report["ok"] is False
    assert ("TCA_LINE_UNREADABLE", "error", "LOW") in marks
    assert ("TAC_TEXT_LEFT_OUT", "warning", "XX") in marks


def test_empty_intensity_is_still_an_error() -> None:
    """Only a typed value gives a warning; a label without a value cannot be read."""
    tac = TCA.replace("WKN", "", 1)
    issues = _post("lint-tac", {"tac": tac, "product": "tca"})["issues"]
    assert ("TCA_LINE_UNREADABLE", "error") in {(item["code"], item["severity"]) for item in issues}  # type: ignore[index,union-attr]
