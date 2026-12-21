"""API contract: remarks on/off + INVALID_AHL heading (CMO UX streamlining).

Pairs with apps/e2e/ui-redesign-convert-regressions.e2e.spec.ts (the CMO UX spec retired with the old Convert workbench).
[Corpus: api] [Corpus: journeys §UJ-026] [Corpus: tests]
"""

from __future__ import annotations

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from src.api import app
from src.utilities.security import verify_supabase_token

_TAC = "METAR KJFK 231751Z 18012KT 10SM FEW040 15/07 A3005 RMK AO2 SLP176="
_METAR = "METAR TNCM 081200Z 10010KT 9999 FEW018 30/24 Q1017 NOSIG="


@pytest.fixture
def client() -> Iterator[TestClient]:
    async def override_verify_token() -> dict[str, str]:
        return {"sub": "test-user", "aud": "test-aud"}

    app.dependency_overrides[verify_supabase_token] = override_verify_token
    test_client = TestClient(app)
    yield test_client
    app.dependency_overrides.clear()


def test_include_national_remarks_false_echoes_remarks_excluded(
    client: TestClient,
) -> None:
    response = client.post(
        "/api/v1/convert",
        files={
            "manual_text": (None, _TAC),
            "product": (None, "METAR"),
            "conversion_library_id": (None, "LIB.CONVERSION.ICAO_2025"),
            "iwxxm_version": (None, "2025-2"),
            "lint": (None, "false"),
            "include_national_remarks": (None, "false"),
        },
    )
    assert response.status_code == 200, response.text[:500]
    body = response.json()
    codes = [i.get("code") for i in (body.get("issues") or [])]
    assert "REMARKS_EXCLUDED" in codes
    assert body.get("successful", 0) >= 1


def test_malformed_heading_returns_invalid_ahl_detail(client: TestClient) -> None:
    response = client.post(
        "/api/v1/convert",
        data={
            "manual_text": f"QQXX31 TNCM 081200\n{_METAR}",
            "product": "METAR",
            "lint": "false",
        },
    )
    assert response.status_code == 422
    detail = response.json()["detail"]
    assert detail["code"] == "INVALID_AHL"
    assert "abbreviated heading" in detail["message"].lower()
