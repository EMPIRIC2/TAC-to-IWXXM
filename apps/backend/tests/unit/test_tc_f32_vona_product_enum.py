"""T2.7 / TC-F32-006 - runtime ``product=vona`` enum (S040 / EV-032 / S02.M1).

Accepts ``vona`` (case-insensitive) on lint/decode/convert; rejects unknown
aliases by name per api-contract.

Normalize smoke marked ``ev032_smoke`` for path-filtered pre-commit canary (T2.8).
"""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from src import api as api_module
from src.models.public_api import LintRequest
from src.utilities.security import verify_supabase_token

ANNEX3 = (
    Path(__file__).resolve().parents[4]
    / "packages"
    / "tac2iwxxm"
    / "tests"
    / "fixtures"
    / "annex3_golden"
    / "vona_a7_1.tac"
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


@pytest.mark.ev032_smoke
def test_product_vona_in_any_case() -> None:
    assert LintRequest(tac="VONA", product="VONA").product == "vona"
    with pytest.raises(ValidationError):
        LintRequest(tac="VONA", product="volcano")


def test_lint_tac_accepts_product_vona(client: TestClient) -> None:
    tac = ANNEX3.read_text(encoding="utf-8")
    response = _multipart(client, "/api/v1/lint-tac", {"tac": tac, "product": "vona"})
    assert response.status_code == 200, response.text[:400]
    assert response.json()["ok"] is True


def test_decode_tac_accepts_product_vona(client: TestClient) -> None:
    tac = ANNEX3.read_text(encoding="utf-8")
    response = _multipart(client, "/api/v1/decode-tac", {"tac": tac, "product": "VONA"})
    assert response.status_code == 200, response.text[:400]
    body = response.json()
    assert "summary" in body
    assert body["segments"]
    assert any("Volcano" in segment["explanation"] for segment in body["segments"])
    assert not (len(body["residuals"]) == 1 and body["residuals"][0]["text"].strip() == tac.strip())


def test_convert_accepts_product_vona(client: TestClient) -> None:
    tac = ANNEX3.read_text(encoding="utf-8")
    response = _multipart(
        client,
        "/api/v1/convert",
        {"tac": tac, "product": "vona"},
    )
    assert response.status_code == 200, response.text[:800]
    body = response.json()
    results = body["reports"]
    assert results, body
    xml = results[0]["iwxxm"] or ""
    assert "VolcanoObservatoryNoticeForAviation" in xml
    assert "VolcanicAshAdvisory" not in xml
    assert "SpaceWeatherAdvisory" not in xml


@pytest.mark.parametrize("bad", ["volcano", "VON", "notaproduct"])
def test_convert_rejects_unknown_product_alias(client: TestClient, bad: str) -> None:
    response = _multipart(
        client,
        "/api/v1/convert",
        {"tac": "VONA\nDTG: 20240216/0130Z\n", "product": bad},
    )
    assert response.status_code == 422, response.text[:400]
    assert response.json()["message"].startswith("product: ")
