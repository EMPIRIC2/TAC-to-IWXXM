"""API lint + convert for Belize incomplete TAF issue time ``15055Z``.

[Corpus: api] [Corpus: product §F6/F10/F20] [Corpus: tests]
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from src import api as api_module
from src.utilities.security import verify_supabase_token

_TRUNCATED = "TAF MZBZ 15055Z 1512/1618 09010KT 9999 FEW020 SCT040="
_GOOD = "TAF MZBZ 151055Z 1512/1618 09010KT 9999 FEW020 SCT040="


@pytest.fixture
def client() -> TestClient:
    async def override_verify_token() -> dict[str, str]:
        return {"sub": "test-user", "aud": "test-aud"}

    api_module.app.dependency_overrides[verify_supabase_token] = override_verify_token
    test_client = TestClient(api_module.app)
    yield test_client
    api_module.app.dependency_overrides.clear()


def _multipart(
    client: TestClient,
    *,
    path: str,
    manual_text: str,
    product: str = "TAF",
    preview: str | None = None,
) -> object:
    files: dict[str, tuple[None, str]] = {
        "manual_text": (None, manual_text),
        "product": (None, product),
        "conversion_library_id": (None, "LIB.CONVERSION.ICAO_2025"),
        "lint": (None, "false"),
    }
    if preview is not None:
        files["preview"] = (None, preview)
    return client.post(path, files=files)


def test_lint_api_flags_incomplete_issue_time(client: TestClient) -> None:
    """V-: POST /api/v1/lint-tac returns INCOMPLETE_ISSUE_TIME for ``15055Z``."""
    response = _multipart(client, path="/api/v1/lint-tac", manual_text=_TRUNCATED)
    assert response.status_code == 200, response.text[:500]
    body = response.json()
    codes = [i.get("code") for i in (body.get("issues") or [])]
    assert "INCOMPLETE_ISSUE_TIME" in codes
    issue = next(i for i in body["issues"] if i["code"] == "INCOMPLETE_ISSUE_TIME")
    assert "15055Z" in issue["message"]


def test_convert_preview_api_surfaces_incomplete_in_failed_spans(client: TestClient) -> None:
    """F / soft-preview: convert returns ok=false with incomplete issue messaging."""
    response = _multipart(
        client,
        path="/api/v1/convert",
        manual_text=_TRUNCATED,
        preview="true",
    )
    assert response.status_code == 200, response.text[:500]
    body = response.json()
    assert body.get("ok") is False
    spans = body.get("failed_spans") or []
    assert spans
    joined = " ".join(f"{s.get('code', '')} {s.get('message', '')}" for s in spans)
    assert "15055Z" in joined or "INCOMPLETE_ISSUE_TIME" in joined or "incomplete" in joined.lower()


def test_convert_hard_api_quarantines_without_autocorrect(client: TestClient) -> None:
    """F: hard convert quarantine keeps ``15055Z`` in TAC; no invented ``151055Z`` stamp."""
    response = _multipart(client, path="/api/v1/convert", manual_text=_TRUNCATED)
    assert response.status_code == 200, response.text[:500]
    body = response.json()
    xml = ""
    for row in body.get("results") or []:
        xml += row.get("content") or ""
    assert "15055Z" in xml or any("15055Z" in str(i) for i in (body.get("issues") or body.get("errors") or []))
    # Must not silently rewrite the truncated token into a six-digit stamp in TAC attr.
    if "translationFailedTAC" in xml:
        assert 'translationFailedTAC="TAF MZBZ 15055Z' in xml or "15055Z" in xml
        assert "151055Z" not in xml.split("translationFailedTAC", 1)[-1][:80]


def test_convert_api_success_valid_issue_time(client: TestClient) -> None:
    """S / V+: valid ``151055Z`` converts successfully."""
    response = _multipart(client, path="/api/v1/convert", manual_text=_GOOD)
    assert response.status_code == 200, response.text[:500]
    body = response.json()
    assert (body.get("successful") or 0) >= 1 or body.get("ok") is not False
    results = body.get("results") or []
    assert results
    assert "translationFailedTAC" not in (results[0].get("content") or "")
