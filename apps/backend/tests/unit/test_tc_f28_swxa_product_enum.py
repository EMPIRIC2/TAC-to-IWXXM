"""T11.5 / TC-F28-006 - runtime ``product=swxa`` enum (S036 / EV-029 / S02.M1).

Accepts ``swxa`` (case-insensitive) on lint/decode/convert; rejects ``swx``
by name (422).
"""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from src import api as api_module
from src.utilities.security import verify_supabase_token

ANNEX3 = (
    Path(__file__).resolve().parents[4]
    / "packages"
    / "tac2iwxxm"
    / "tests"
    / "fixtures"
    / "annex3_golden"
    / "swxa_a7_3.tac"
)


@pytest.fixture
def client():
    async def override_verify_token():
        return {"sub": "test-user", "aud": "test-aud"}

    api_module.app.dependency_overrides[verify_supabase_token] = override_verify_token
    test_client = TestClient(api_module.app)
    yield test_client
    api_module.app.dependency_overrides.clear()


def _multipart(client: TestClient, path: str, fields: dict[str, str]):
    return client.post(path, json=fields)


def test_lint_tac_accepts_product_swxa(client: TestClient) -> None:
    tac = ANNEX3.read_text(encoding="utf-8")
    response = _multipart(client, "/api/v1/lint-tac", {"tac": tac, "product": "swxa"})
    assert response.status_code == 200, response.text[:400]
    assert response.json()["ok"] is True


def test_decode_tac_accepts_product_swxa(client: TestClient) -> None:
    tac = ANNEX3.read_text(encoding="utf-8")
    response = _multipart(client, "/api/v1/decode-tac", {"tac": tac, "product": "SWXA"})
    assert response.status_code == 200, response.text[:400]
    body = response.json()
    assert "summary" in body
    assert body["segments"]
    assert any("Space weather centre" in segment["explanation"] for segment in body["segments"])
    assert not (len(body["residuals"]) == 1 and body["residuals"][0]["text"].strip() == tac.strip())


def test_convert_accepts_product_swxa(client: TestClient) -> None:
    tac = ANNEX3.read_text(encoding="utf-8")
    response = _multipart(
        client,
        "/api/v1/convert",
        {"tac": tac, "product": "swxa"},
    )
    assert response.status_code == 200, response.text[:800]
    body = response.json()
    results = body["reports"]
    assert results, body
    xml = results[0]["iwxxm"] or ""
    assert "SpaceWeatherAdvisory" in xml


@pytest.mark.parametrize("bad", ["swx", "SWX", "notaproduct"])
def test_convert_rejects_unknown_product_alias(client: TestClient, bad: str) -> None:
    response = _multipart(
        client,
        "/api/v1/convert",
        {"tac": "SWX ADVISORY\nDTG: 20201108/0100Z\n", "product": bad},
    )
    assert response.status_code == 422, response.text[:400]
    assert response.json()["message"].startswith("product: ")
