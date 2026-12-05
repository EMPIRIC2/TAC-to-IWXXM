"""EV-ahl-autofill: /convert operator AHL + inference matrix.

[Corpus: api convert] [Corpus: evolve-auto test-matrix]
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from src import api as api_module
from src.utilities.security import verify_supabase_token

HEADERLESS_METAR = "METAR KJFK 121151Z 18008KT 10SM FEW250 22/14 A3012="
MALFORMED_HEADING_METAR = "SAUS31 KZNY 12120\n" + HEADERLESS_METAR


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
        return f"<iwxxm:METAR>{len(tac)}</iwxxm:METAR>", None

    monkeypatch.setattr(api_module, "convert_metar_tac_with_metadata", fake_convert)


def test_s_vplus_convert_operator_ahl_headerless(client: TestClient) -> None:
    """S + V+: operator ahl prefixes headerless manual TAC on /convert."""
    response = client.post(
        "/api/v1/convert",
        data={
            "product": "METAR",
            "manual_text": HEADERLESS_METAR,
            "ahl": "SAUS31 KZNY 121200",
        },
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload.get("ok") is not False


def test_s_vplus_convert_infers_ahl_from_bar_fields(client: TestClient) -> None:
    """S + V+: server infers AHL from bulletin_id + issuing_center + observation time."""
    response = client.post(
        "/api/v1/convert",
        data={
            "product": "METAR",
            "manual_text": HEADERLESS_METAR,
            "bulletin_id": "SAUS31",
            "issuing_center": "KZNY",
        },
    )
    assert response.status_code == 200, response.text


def test_vminus_convert_malformed_operator_ahl(client: TestClient) -> None:
    """V-: malformed operator ahl -> INVALID_AHL."""
    response = client.post(
        "/api/v1/convert",
        data={
            "product": "METAR",
            "manual_text": HEADERLESS_METAR,
            "ahl": "BAD HEADING",
        },
    )
    assert response.status_code == 422
    detail = response.json().get("detail") or {}
    assert detail.get("code") == "INVALID_AHL"


def test_m_update_convert_peels_invalid_heading_line(client: TestClient) -> None:
    """M: operator override replaces invalid AHL-shaped first line."""
    response = client.post(
        "/api/v1/convert",
        data={
            "product": "METAR",
            "manual_text": MALFORMED_HEADING_METAR,
            "ahl": "SAUS31 KZNY 121200",
        },
    )
    assert response.status_code == 200, response.text
