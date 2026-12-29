"""EV-013 / UJ-026 - convert API echoes REMARKS_EXCLUDED / retains iwxxm_us free text."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from src import api as api_module
from src.utilities.security import verify_supabase_token


@pytest.fixture
def client():
    async def override_verify_token():
        return {"sub": "test-user", "aud": "test-aud"}

    api_module.app.dependency_overrides[verify_supabase_token] = override_verify_token
    test_client = TestClient(api_module.app)
    yield test_client
    api_module.app.dependency_overrides.clear()


def _convert(client: TestClient, *, tac: str) -> dict:
    response = client.post(
        "/api/v1/convert",
        json={"tac": tac, "product": "METAR", "iwxxm_version": "2025-2"},
    )
    assert response.status_code == 200, response.text[:500]
    return response.json()


def test_annex3_convert_echoes_remarks_excluded(client: TestClient) -> None:
    tac = "METAR KJFK 231751Z 18012KT 10SM FEW040 15/07 A3005 RMK AO2 SLP176="
    body = _convert(client, tac=tac)
    codes = [i.get("code") for i in (body["reports"][0]["issues"])]
    assert "REMARKS_EXCLUDED" in codes
    assert body["ok"] is True
    xml = body["reports"][0]["iwxxm"] or ""
    assert "iwxxm-us:Addendum" not in xml
