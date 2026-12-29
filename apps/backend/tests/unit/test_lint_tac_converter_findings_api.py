"""``POST /api/v1/lint-tac`` also tells what the converter cannot read or leaves out.

[Corpus: api §lint-tac] [Corpus: fr FR-105] [Corpus: tests]
"""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from src.api import app
from src.services import convert_reports

CLIENT = TestClient(app)
LINES = Path(__file__).resolve().parents[4] / "packages" / "tac2iwxxm" / "tests" / "fixtures" / "advisory_lines"
AREA = "WI N1200 W06000 - N1200 W05800 - N1000 W05800 - N1000 W06000 - N1200 W06000"
SIGMET = f"TTZP SIGMET 1 VALID 241200/241600 TTPP- TTZP PIARCO FIR SEV TURB FCST {AREA} FL250/370 MOV W 10KT NC="
TCA = (LINES / "tca_darwin_narelle.tac").read_text(encoding="utf-8")
METAR = "METAR {station} 241200Z 09012KT 9999 FEW018 29/24 Q1013 NOSIG="


def _lint(tac: str, product: str) -> list[tuple[str, str, str]]:
    """Return code, severity and marked text of each finding that is not a note."""
    response = CLIENT.post("/api/v1/lint-tac", json={"tac": tac, "product": product})
    assert response.status_code == 200, response.text[:300]
    return [
        (item["code"], item["severity"], tac[item["start"] or 0 : item["end"] or 0])
        for item in response.json()["issues"]
        if item["severity"] != "info"
    ]


def test_unreadable_advisory_line_is_an_error_on_that_text() -> None:
    """The converter would leave the text out of the document."""
    tac = TCA.replace("+6HR:  30KT", "+6HR:  30KT GUST 45KT")
    assert tac != TCA
    assert ("TCA_LINE_UNREADABLE", "error", "30KT GUST 45KT") in _lint(tac, "tca")
    assert "TCA_LINE_UNREADABLE" not in {code for code, _, _ in _lint(TCA, "tca")}


def test_text_that_is_left_out_is_a_warning_on_that_text() -> None:
    """A typed intensity stays in the TAC."""
    assert _lint(SIGMET.replace("NC=", "XX="), "sigmet") == [("TAC_TEXT_LEFT_OUT", "warning", "XX")]
    assert _lint(SIGMET, "sigmet") == []


def test_unknown_station_is_a_warning_on_the_station() -> None:
    """The mark covers the four letters only."""
    assert _lint(METAR.format(station="ZZZZ"), "metar") == [("UNKNOWN_ICAO", "warning", "ZZZZ")]
    assert _lint(METAR.format(station="TTPP"), "metar") == []


def test_same_findings_as_convert() -> None:
    """The user sees the same words while typing and after Convert."""
    tac = SIGMET.replace("NC=", "XX=")
    linted = CLIENT.post("/api/v1/lint-tac", json={"tac": tac, "product": "sigmet"}).json()["issues"]
    report = CLIENT.post("/api/v1/convert", json={"tac": tac, "product": "sigmet"}).json()["reports"][0]
    assert [item for item in linted if item["severity"] != "info"] == [
        item for item in report["issues"] if item["severity"] != "info"
    ]


def test_nothing_is_recorded(monkeypatch: pytest.MonkeyPatch) -> None:
    """A check while typing is not a conversion."""

    def refuse(*args: object, **kwargs: object) -> None:
        pytest.fail("a check must not be recorded")

    monkeypatch.setattr(convert_reports.statistics_service, "log_translation", refuse)
    monkeypatch.setattr(convert_reports.webhook_service, "notify_translation_success", refuse)
    monkeypatch.setattr(convert_reports.webhook_service, "notify_translation_failed", refuse)
    monkeypatch.setattr(convert_reports, "record_tac_observation", refuse)
    assert _lint(SIGMET.replace("NC=", "XX="), "sigmet")


@pytest.mark.parametrize(
    "tac",
    [
        METAR.format(station="ZZZZ") + "\n" + METAR.format(station="ZZZZ"),
        "SATD31 TTPP 241200\n" + METAR.format(station="ZZZZ"),
        "<iwxxm/>",
    ],
    ids=["two reports", "bulletin", "xml"],
)
def test_only_one_report_is_read_by_the_converter(tac: str) -> None:
    """Several reports are checked with the rules only; each gets its own answer from Convert."""
    assert "UNKNOWN_ICAO" not in {code for code, _, _ in _lint(tac, "metar")}
