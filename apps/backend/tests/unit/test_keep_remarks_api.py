"""``POST /api/v1/convert`` with ``keep_remarks``: the remarks as one comment in the IWXXM.

[Corpus: api §convert] [Corpus: fr FR-105] [Corpus: tests]
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from lxml.etree import fromstring
from src.api import app

CLIENT = TestClient(app)
TAC = "METAR TTPP 241200Z 09012KT 9999 FEW018 29/24 Q1013 NOSIG RMK {remarks}="


def _convert(remarks: str, **options: object) -> dict[str, object]:
    body = {"tac": TAC.format(remarks=remarks), "product": "metar", "date": "2026-12-24", **options}
    response = CLIENT.post("/api/v1/convert", json=body)
    assert response.status_code == 200, response.text[:300]
    return response.json()["reports"][0]


def _notes(report: dict[str, object]) -> list[tuple[str, str]]:
    return [(item["code"], item["severity"]) for item in report["issues"] if item["code"].startswith("REMARKS")]


@pytest.mark.parametrize(
    ("remarks", "comment"),
    [
        ("HZY OVER HILLS", "<!-- RMK HZY OVER HILLS -->"),
        ("HZY -- OVER HILLS", "<!-- RMK HZY - - OVER HILLS -->"),
        ("HZY --- A-->B", "<!-- RMK HZY - - - A- ->B -->"),
        ("ENDS WITH -", "<!-- RMK ENDS WITH - -->"),
        ("TWO   SPACES & <TAG>", "<!-- RMK TWO SPACES & <TAG> -->"),
    ],
)
def test_remarks_are_one_comment_before_the_closing_tag(remarks: str, comment: str) -> None:
    """The comment is the last thing in the document, and all five steps pass."""
    report = _convert(remarks, keep_remarks=True)
    text = str(report["iwxxm"]).rstrip()
    assert text.count("<!--") == 1
    assert text[: text.rindex("</")].rstrip().endswith(comment)
    fromstring(text.encode())
    assert _notes(report) == [("REMARKS_RETAINED", "info")]
    checked = CLIENT.post("/api/v1/validate", json={"iwxxm": report["iwxxm"]}).json()
    assert checked["ok"] is True, checked["issues"]
    assert set(checked["steps"].values()) == {"passed"}


@pytest.mark.parametrize("options", [{}, {"keep_remarks": False}])
def test_without_the_option_the_remarks_stay_out(options: dict[str, object]) -> None:
    """The answer is the same as before the option existed."""
    report = _convert("HZY OVER HILLS", **options)
    assert "HZY" not in str(report["iwxxm"])
    assert _notes(report) == [("REMARKS_EXCLUDED", "info")]
    kept = _convert("HZY OVER HILLS", keep_remarks=True)
    assert str(kept["iwxxm"]).replace("<!-- RMK HZY OVER HILLS -->", "").split() == str(report["iwxxm"]).split()


def test_report_without_remarks_has_no_comment() -> None:
    """There is nothing to keep."""
    body = {"tac": TAC.replace(" RMK {remarks}", ""), "product": "metar", "keep_remarks": True}
    report = CLIENT.post("/api/v1/convert", json=body).json()["reports"][0]
    assert "<!--" not in report["iwxxm"]
    assert _notes(report) == []


def test_report_that_cannot_be_converted_keeps_no_remarks() -> None:
    """Without a document there is no place for the comment."""
    body = {"tac": "METAR TTPP RMK HZY=", "product": "metar", "keep_remarks": True}
    report = CLIENT.post("/api/v1/convert", json=body).json()["reports"][0]
    assert report["ok"] is False
    assert "REMARKS_RETAINED" not in {item["code"] for item in report["issues"]}
