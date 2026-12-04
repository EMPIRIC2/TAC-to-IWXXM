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


def _lint(client: TestClient, tac: str, *, product: str = "METAR") -> dict[str, object]:
    response = client.post(
        "/api/v1/lint-tac",
        files={
            "manual_text": (None, tac),
            "product": (None, product),
        },
    )
    assert response.status_code == 200
    return response.json()


@pytest.mark.parametrize(
    ("product", "tac"),
    [
        ("METAR", "METAR TTPP 080700Z 00000KT 9000 VCSH FEW015 27/24 Q1013 NOSIG="),
        ("METAR", "METAR TGPY 072000Z 12014KT 9999 VCSH SCT020 32/25 Q1012 NOSIG="),
        (
            "SPECI",
            "SPECI TBPB 251705Z 08013G26KT 9999 2000NE SHRA VCSH BKN010CB BKN012 28/26 Q1016 TEMPO TSRA=",
        ),
    ],
)
def test_lint_tac_cmo_vcsh_not_invalid_weather(client: TestClient, product: str, tac: str) -> None:
    """V+: CMO TTPP/TGPY/TBPB VCSH must not surface INVALID_WEATHER via /lint-tac."""
    payload = _lint(client, tac, product=product)
    codes = {issue["code"] for issue in payload["issues"]}  # type: ignore[index]
    assert "INVALID_WEATHER" not in codes


def test_lint_tac_invalid_wx_control_failure(client: TestClient) -> None:
    """V-: nonsense present weather still emits INVALID_WEATHER."""
    payload = _lint(
        client,
        "METAR TTPP 080700Z 00000KT 9000 ZZWX FEW015 27/24 Q1013 NOSIG=",
    )
    codes = {issue["code"] for issue in payload["issues"]}  # type: ignore[index]
    assert "INVALID_WEATHER" in codes


def test_convert_cmo_vcsh_emits_present_weather(client: TestClient) -> None:
    """S x V+: POST /convert body VCSH becomes IWXXM presentWeather (TTPP)."""
    tac = "METAR TTPP 080700Z 00000KT 9000 VCSH FEW015 27/24 Q1013 NOSIG="
    response = client.post(
        "/api/v1/convert",
        files={
            "manual_text": (None, tac),
            "product": (None, "METAR"),
            "conversion_library_id": (None, "LIB.CONVERSION.ICAO_2025"),
            "iwxxm_version": (None, "2025-2"),
            "bulletin_date": (None, "2026-10-08"),
            "lint": (None, "false"),
        },
    )
    assert response.status_code == 200, response.text[:500]
    payload = response.json()
    xml = (payload.get("results") or [{}])[0].get("content") or ""
    assert "4678/VCSH" in xml
    issue_codes = {i.get("code") for i in (payload.get("issues") or [])}
    assert "INVALID_WEATHER" not in issue_codes
    assert "PARTIAL_DECODE" not in issue_codes
