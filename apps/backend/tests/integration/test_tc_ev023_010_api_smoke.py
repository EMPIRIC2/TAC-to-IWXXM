"""T7.1 / TC-EV023 API convert+validate smoke (S030 / EV-023).

In-process FastAPI client (CI). Covers default convert + NSC omit
layers + validate path on convert output. Live H4-H5 deferred to T7.4 / 13.
"""

from __future__ import annotations

import re
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from src.api import app
from src.utilities.security import verify_supabase_token

pytestmark = [pytest.mark.integration, pytest.mark.smoke]

_METAR_OK = "METAR KJFK 231751Z 18012KT 9999 FEW020 15/07 Q1013="
# NSC exclusivity - must not emit layered cloud children (TC-EV023-001).
_METAR_NSC = "METAR KJFK 231751Z 18012KT 9999 NSC 15/07 Q1013="


def _multipart_post(client: TestClient, path: str, fields: dict[str, str]):
    return client.post(path, json=fields)


def _attr(xml: str, name: str) -> str | None:
    m = re.search(rf'\b{re.escape(name)}="([^"]*)"', xml)
    return m.group(1) if m else None


@pytest.fixture
def smoke_client() -> Iterator[TestClient]:
    async def _auth_user() -> dict[str, str]:
        return {"sub": "ev023-smoke-user", "aud": "test"}

    app.dependency_overrides[verify_supabase_token] = _auth_user
    client = TestClient(app)
    yield client
    app.dependency_overrides.clear()


def test_tc_ev023_api_default_convert_omits_translation_centre(smoke_client: TestClient) -> None:
    resp = _multipart_post(
        smoke_client,
        "/api/v1/convert",
        {"tac": _METAR_OK, "product": "METAR", "iwxxm_version": "2025-2"},
    )
    assert resp.status_code == 200, resp.text[:800]
    body = resp.json()
    results = body["reports"]
    assert results, body
    xml = results[0]["iwxxm"] or ""
    assert "iwxxm:METAR" in xml or "METAR" in xml
    assert _attr(xml, "translationCentreDesignator") is None
    assert _attr(xml, "translationCentreName") is None


def test_tc_ev023_api_nsc_convert_and_validate(smoke_client: TestClient) -> None:
    convert = _multipart_post(
        smoke_client,
        "/api/v1/convert",
        {"tac": _METAR_NSC, "product": "METAR", "iwxxm_version": "2025-2"},
    )
    assert convert.status_code == 200, convert.text[:800]
    results = convert.json()["reports"]
    assert results
    xml = results[0]["iwxxm"] or ""
    assert "CloudLayer" not in xml
    assert "NSC" in xml or "nothingOfOperationalSignificance" in xml or "cloud" in xml.lower()

    validate = smoke_client.post(
        "/api/v1/validate",
        json={"iwxxm": xml, "iwxxm_version": "2025-2"},
    )
    assert validate.status_code == 200, validate.text[:800]
    assert validate.json()["ok"] is True, validate.json()["issues"]
