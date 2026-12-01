"""API acknowledgment of VCSH on POST /decode-tac and Code names dictionary.

[Corpus: product §F9] [Corpus: api] [Corpus: tests]
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from src import api as api_module
from src.utilities.security import verify_supabase_token

_VCSH_BODY = "METAR TKPK 191600Z 07009KT 9999 VCSH FEW018 31/24 Q1014="
_VCSH_MULTIDIR = "METAR TGPY 080800Z 11010KT 9999 VCSH FEW017 27/25 Q1014 NOSIG RMK VCSH-NE/E/SE/WNW="


@pytest.fixture
def client() -> TestClient:
    async def override_verify_token() -> dict[str, str]:
        return {"sub": "test-user", "aud": "test-aud"}

    api_module.app.dependency_overrides[verify_supabase_token] = override_verify_token
    test_client = TestClient(api_module.app)
    yield test_client
    api_module.app.dependency_overrides.clear()


def _decode(client: TestClient, tac: str) -> dict[str, object]:
    response = client.post(
        "/api/v1/decode-tac",
        files={
            "manual_text": (None, tac),
            "product": (None, "METAR"),
        },
    )
    assert response.status_code == 200
    return response.json()


def test_decode_tac_body_vcsh_summary_and_segment_success(client: TestClient) -> None:
    """S x V+: body VCSH is a segment and appears in plain-language summary."""
    payload = _decode(client, _VCSH_BODY)
    codes = {seg["code"] for seg in payload["segments"]}  # type: ignore[index]
    assert "VCSH" in codes
    summary = str(payload["summary"])
    assert "Showers in the vicinity" in summary
    assert "VCSH" not in {r["text"] for r in payload["residuals"]}  # type: ignore[index]


def test_decode_tac_multidir_remark_acknowledged(client: TestClient) -> None:
    """S x V+: multi-dir RMK VCSH is explained; no PARTIAL residual for that token."""
    payload = _decode(client, _VCSH_MULTIDIR)
    by_code = {seg["code"]: seg["explanation"] for seg in payload["segments"]}  # type: ignore[index]
    assert by_code["VCSH"] == "Showers in the vicinity"
    assert "Northeast" in by_code["VCSH-NE/E/SE/WNW"]
    assert "West-northwest" in by_code["VCSH-NE/E/SE/WNW"]
    residual_texts = {r["text"] for r in payload["residuals"]}  # type: ignore[index]
    assert "VCSH-NE/E/SE/WNW" not in residual_texts
    assert "Showers in the vicinity" in str(payload["summary"])


def test_decode_tac_invalid_vcsh_remark_failure(client: TestClient) -> None:
    """F x V-: malformed VCSH-* remains residual / not invented."""
    tac = "METAR TGPY 080800Z 11010KT 9999 FEW017 27/25 Q1014 NOSIG RMK VCSH-FOO="
    payload = _decode(client, tac)
    residual_texts = {r["text"] for r in payload["residuals"]}  # type: ignore[index]
    assert "VCSH-FOO" in residual_texts
    assert "Not decoded: VCSH-FOO" in str(payload["summary"])


def test_code_name_dictionary_lists_vcsh(client: TestClient) -> None:
    """Read/query: GET /code-name-dictionary includes VCSH for operator lookup."""
    response = client.get("/api/v1/code-name-dictionary", params={"q": "VCSH"})
    assert response.status_code == 200
    rows = response.json()["items"]
    codes = {row["code"] for row in rows}
    assert "VCSH" in codes
    vcsh = next(row for row in rows if row["code"] == "VCSH")
    assert "vicinity" in vcsh["meaning"].lower()
    assert "shower" in vcsh["meaning"].lower()
