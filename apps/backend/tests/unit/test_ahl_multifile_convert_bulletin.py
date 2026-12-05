"""EV-ahl-multifile-operator: convert-bulletin ahl + multi-file green/red matrix.

[Corpus: api convert-bulletin] [Corpus: tests] [Corpus: evolve-auto test-matrix]
"""

from __future__ import annotations

import io

import pytest
from fastapi.testclient import TestClient
from src import api as api_module
from src.utilities.security import verify_supabase_token

FILE_A = """\
SAUS31 KZNY 121200
METAR KJFK 121151Z 18008KT 10SM FEW250 22/14 A3012=
"""

FILE_B = """\
SAUS31 KLGA 121200
METAR KLGA 121151Z 19010KT 10SM SCT040 21/13 A3010=
"""

BODY_ONLY = "METAR KJFK 121151Z 18008KT 10SM FEW250 22/14 A3012="


@pytest.fixture
def client():
    async def override_verify_token():
        return {"sub": "test-user", "aud": "test-aud"}

    api_module.app.dependency_overrides[verify_supabase_token] = override_verify_token
    test_client = TestClient(api_module.app)
    yield test_client
    api_module.app.dependency_overrides.clear()


@pytest.fixture(autouse=True)
def _fast_convert(monkeypatch: pytest.MonkeyPatch) -> None:
    def fake_convert(tac: str, **kwargs):
        return f"<iwxxm:METAR>{tac[:24]}</iwxxm:METAR>", None

    monkeypatch.setattr(api_module, "convert_metar_tac_with_metadata", fake_convert)


def test_s_vplus_operator_ahl_with_headerless_manual(client: TestClient) -> None:
    """S + V+: operator ahl prefixes headerless TAC."""
    response = client.post(
        "/api/v1/convert-bulletin",
        files={
            "manual_text": (None, BODY_ONLY),
            "ahl": (None, "SAUS31 KZNY 121200"),
            "product": (None, "METAR"),
            "profile": (None, "ICAO_2025"),
            "lint": (None, "false"),
        },
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["bulletin_meta"]["ahl"] == "SAUS31 KZNY 121200"
    assert payload["bulletin_meta"]["report_count"] == 1
    assert payload["results"][0]["ok"] is True


def test_vminus_malformed_operator_ahl(client: TestClient) -> None:
    """V-: malformed ahl -> INVALID_AHL."""
    response = client.post(
        "/api/v1/convert-bulletin",
        files={
            "manual_text": (None, BODY_ONLY),
            "ahl": (None, "BAD HEADING"),
            "product": (None, "METAR"),
            "lint": (None, "false"),
        },
    )
    assert response.status_code == 422
    detail = response.json()["detail"]
    assert detail["code"] == "INVALID_AHL"


def test_f_empty_bulletin_operator_ahl_only(client: TestClient) -> None:
    """F: ahl with empty body -> empty_bulletin."""
    response = client.post(
        "/api/v1/convert-bulletin",
        files={
            "ahl": (None, "SAUS31 KZNY 121200"),
            "product": (None, "METAR"),
            "lint": (None, "false"),
        },
    )
    assert response.status_code == 400
    detail = response.json()["detail"]
    assert detail["code"] == "empty_bulletin"


def test_s_multi_file_per_ahl(client: TestClient) -> None:
    """S: two files each with AHL -> flattened results (not joined)."""
    response = client.post(
        "/api/v1/convert-bulletin",
        data={"product": "METAR", "lint": "false"},
        files=[
            ("files", ("a.tac", io.BytesIO(FILE_A.encode()), "text/plain")),
            ("files", ("b.tac", io.BytesIO(FILE_B.encode()), "text/plain")),
        ],
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["bulletin_meta"]["ahl"] == "SAUS31 KZNY 121200"
    assert payload["bulletin_meta"]["report_count"] == 2
    assert len(payload["results"]) == 2
    assert payload["results"][0]["tac_input"].startswith("METAR KJFK")
    assert payload["results"][1]["tac_input"].startswith("METAR KLGA")
    assert payload["results"][0]["ok"] is True
    assert payload["results"][1]["ok"] is True


def test_f_multi_file_second_malformed_ahl(client: TestClient) -> None:
    """F: second file malformed AHL -> whole-request INVALID_AHL."""
    bad = "NOT AHL\nMETAR KJFK 121151Z 18008KT 10SM FEW250 22/14 A3012=\n"
    response = client.post(
        "/api/v1/convert-bulletin",
        data={"product": "METAR", "lint": "false"},
        files=[
            ("files", ("a.tac", io.BytesIO(FILE_A.encode()), "text/plain")),
            ("files", ("bad.tac", io.BytesIO(bad.encode()), "text/plain")),
        ],
    )
    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "INVALID_AHL"


def test_f_product_mismatch(client: TestClient) -> None:
    """F: METAR AHL with TAF product -> split failure."""
    response = client.post(
        "/api/v1/convert-bulletin",
        files={
            "manual_text": (None, FILE_A),
            "product": (None, "TAF"),
            "lint": (None, "false"),
        },
    )
    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "INVALID_AHL"
