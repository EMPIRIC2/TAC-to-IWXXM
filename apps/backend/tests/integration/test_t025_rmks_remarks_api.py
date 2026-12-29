"""T025 — API convert RMKS remarks enablement (ICAO ship + emit-package US).

[Corpus: product F21/F35]
"""

from __future__ import annotations

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from src.api import app
from src.utilities.security import verify_supabase_token

from tac2iwxxm import convert as pkg_convert

pytestmark = [pytest.mark.integration]

_TAC_RMKS = "METAR KJFK 231751Z 18012KT 10SM CLR 15/07 A3005 RMKS AO2 SLP176="
_TAC_FREE = "METAR KJFK 231751Z 18012KT 10SM CLR 15/07 A3005 RMKS AO2 WND DATA ESTMD="
_TAC_RMKX = "METAR KJFK 231751Z 18012KT 10SM CLR 15/07 A3005 RMKX AO2 SLP176="


def _multipart_post(client: TestClient, fields: dict[str, str]):
    return client.post("/api/v1/convert", json=fields)


@pytest.fixture
def api_client() -> Iterator[TestClient]:
    async def _auth_user() -> dict[str, str]:
        return {"sub": "t025-rmks-user", "aud": "test"}

    app.dependency_overrides[verify_supabase_token] = _auth_user
    client = TestClient(app)
    yield client
    app.dependency_overrides.clear()


def _issue_codes(body: dict) -> set[str]:
    return {str(i.get("code")) for i in (body["reports"][0]["issues"]) if i.get("code")}


def test_api_icao_rmks_excludes_not_residual(api_client: TestClient) -> None:
    resp = _multipart_post(
        api_client,
        {"tac": _TAC_RMKS, "product": "METAR", "iwxxm_version": "2025-2"},
    )
    assert resp.status_code == 200, resp.text[:800]
    body = resp.json()
    codes = _issue_codes(body)
    assert "REMARKS_EXCLUDED" in codes
    assert "REMARKS_MARKER_RESIDUAL" not in codes
    xml = body["reports"][0]["iwxxm"] or ""
    assert "AO2" not in xml


def test_emit_package_us_rmks_on_off_and_marker_failure() -> None:
    kept = pkg_convert(
        _TAC_FREE,
        product="METAR",
        profile="US_FAA_NWS",
        include_national_remarks=True,
    )
    omitted = pkg_convert(
        _TAC_FREE,
        product="METAR",
        profile="US_FAA_NWS",
        include_national_remarks=False,
    )
    assert kept.ok
    assert omitted.ok
    assert "WND DATA ESTMD" in (kept.xml or "")
    assert "REMARKS_RETAINED" in {i.code for i in kept.issues}
    assert "WND DATA ESTMD" not in (omitted.xml or "")
    assert "REMARKS_EXCLUDED" in {i.code for i in omitted.issues}
    fail = pkg_convert(
        _TAC_RMKX,
        product="METAR",
        profile="US_FAA_NWS",
        include_national_remarks=True,
    )
    assert "REMARKS_MARKER_RESIDUAL" in {i.code for i in fail.issues}
