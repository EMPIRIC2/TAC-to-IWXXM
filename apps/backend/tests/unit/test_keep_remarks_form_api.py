"""``keep_remarks`` in a request with files.

[Corpus: api §convert] [Corpus: fr FR-107] [Corpus: tests]
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from src.api import app

CLIENT = TestClient(app)
METAR = b"METAR TTPP 241200Z 09012KT 9999 FEW018 29/24 Q1013 NOSIG RMK AO2 TEST="


def _convert(**fields: str) -> tuple[int, str]:
    """Send one file; return the status and the body."""
    response = CLIENT.post(
        "/api/v1/convert",
        data={"product": "metar", **fields},
        files={"files": ("a.tac", METAR, "text/plain")},
    )
    return response.status_code, response.text


@pytest.mark.parametrize(("value", "is_kept"), [("true", True), ("false", False)])
def test_form_takes_the_choice_as_text(value: str, is_kept: bool) -> None:
    """A form has only text values."""
    status, body = _convert(keep_remarks=value)
    assert status == 200, body[:300]
    assert ("AO2 TEST -->" in body) is is_kept


def test_other_text_is_refused_by_name() -> None:
    """A wrong value is not read as a choice."""
    status, body = _convert(keep_remarks="perhaps")
    assert status == 422
    assert "keep_remarks" in body
