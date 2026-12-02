"""Guyana PAR-01: convert-bulletin SA* AHL + SPECI product returns 200.

[Corpus: api] [Corpus: product §F6]
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from src import api as api_module
from src.utilities.security import verify_supabase_token

SAGY_SPECI_TEXT = """\
SAGY31 SYCJ 261029
SPECI SYCJ 261029Z VRB02KT 3000 BR FEW014 25/24 Q1012 NOSIG=
"""


@pytest.fixture
def client() -> TestClient:
    async def override_verify_token() -> dict[str, str]:
        return {"sub": "test-user", "aud": "test-aud"}

    api_module.app.dependency_overrides[verify_supabase_token] = override_verify_token
    test_client = TestClient(api_module.app)
    yield test_client
    api_module.app.dependency_overrides.clear()


def test_convert_bulletin_sagy_sa_ahl_speci_product_200(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    """SA* AHL + SPECI body with product=SPECI peels and converts (HTTP 200)."""
    seen: dict[str, object] = {}

    def fake_convert(tac: str, **kwargs: object) -> tuple[str, None]:
        seen.update(kwargs)
        return f"<iwxxm:SPECI>{tac[:24]}</iwxxm:SPECI>", None

    monkeypatch.setattr(api_module, "convert_metar_tac_with_metadata", fake_convert)

    response = client.post(
        "/api/v1/convert-bulletin",
        files={
            "manual_text": (None, SAGY_SPECI_TEXT),
            "product": (None, "SPECI"),
            "profile": (None, "ICAO_2025"),
            "lint": (None, "false"),
        },
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["bulletin_meta"]["tt"] == "SA"
    assert payload["bulletin_meta"]["aa"] == "GY"
    assert payload["bulletin_meta"]["report_count"] == 1
    assert payload["results"][0]["ok"] is True
    assert payload["results"][0]["tac_input"].startswith("SPECI SYCJ")
    assert seen.get("product") == "SPECI"
