"""API + lint E2E for CMO SIGMET CNL / KKCI convert surfaces.

[Corpus: product §F23] [Corpus: api] [Corpus: tests]
[Corpus: evolve-auto/test-matrix.md]
"""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from src.api import app
from src.utilities.security import verify_supabase_token

pytestmark = [pytest.mark.integration]

FIXTURES = Path(__file__).resolve().parents[4] / "packages" / "tac2iwxxm" / "tests" / "fixtures" / "cmo_sigmet"
CNL_RMK = (FIXTURES / "ttpp_cnl_rmk.tac").read_text(encoding="utf-8")
KKCI = (FIXTURES / "kkci_alfa_12.tac").read_text(encoding="utf-8")
THIN = (FIXTURES / "thin_no_geometry.tac").read_text(encoding="utf-8")


@pytest.fixture
def api_client() -> Iterator[TestClient]:
    async def _auth_user() -> dict[str, str]:
        return {"sub": "cmo-sigmet-user", "aud": "test"}

    app.dependency_overrides[verify_supabase_token] = _auth_user
    client = TestClient(app)
    yield client
    app.dependency_overrides.clear()


def _post(client: TestClient, path: str, fields: dict[str, str]):
    return client.post(path, files={k: (None, v) for k, v in fields.items()})


def test_api_lint_accepts_cnl_with_rmk(api_client: TestClient) -> None:
    """Validation success: CNL + RMK is not INVALID_SIGMET_CNL."""
    response = _post(
        api_client,
        "/api/v1/lint-tac",
        {"manual_text": CNL_RMK, "product": "SIGMET"},
    )
    assert response.status_code == 200, response.text[:500]
    body = response.json()
    codes = {issue["code"] for issue in body.get("issues", [])}
    assert "INVALID_SIGMET_CNL" not in codes
    assert "SIGMET_CNL" in codes
    assert body.get("ok") is True


def test_api_convert_kkci_oceanic_succeeds(api_client: TestClient) -> None:
    """Mutation success: KKCI oceanic SIGMET converts via /api/v1/convert."""
    response = _post(
        api_client,
        "/api/v1/convert",
        {
            "manual_text": KKCI,
            "product": "SIGMET",
            "conversion_library_id": "LIB.CONVERSION.ICAO_2025",
            "lint": "false",
        },
    )
    assert response.status_code == 200, response.text[:800]
    body = response.json()
    results = body.get("results") or []
    assert results, body
    xml = results[0].get("content") or results[0].get("xml") or ""
    assert "sequenceNumber>ALFA 12<" in xml
    assert 'speedOfMotion uom="[kn_i]">10</iwxxm:speedOfMotion>' in xml


def test_api_convert_thin_sigmet_surfaces_failure(api_client: TestClient) -> None:
    """Failure: thin SIGMET without location surfaces convert issues / quarantine."""
    response = _post(
        api_client,
        "/api/v1/convert",
        {
            "manual_text": THIN,
            "product": "SIGMET",
            "conversion_library_id": "LIB.CONVERSION.ICAO_2025",
            "lint": "false",
        },
    )
    assert response.status_code in {200, 400, 422}, response.text[:800]
    body = response.json()
    text = str(body).lower()
    assert (
        "translationfailedtac" in text.replace(" ", "")
        or "missing location" in text
        or "parse" in text
        or body.get("successful", 1) == 0
        or any(
            (issue.get("code") or "").upper() in {"PARSE_ERROR", "TRANSLATION_FAILED", "CONVERSION_ERROR"}
            for result in (body.get("results") or [])
            for issue in (result.get("issues") or [])
        )
        or any(
            (issue.get("code") or "").upper() in {"PARSE_ERROR", "TRANSLATION_FAILED"}
            for issue in (body.get("issues") or [])
        )
    )
