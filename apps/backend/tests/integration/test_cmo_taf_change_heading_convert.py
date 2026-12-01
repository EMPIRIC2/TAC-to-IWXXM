"""API convert: Caribbean TAF heading + change groups (CMO test log).

[Corpus: product §F6] [Corpus: product §F20] [Corpus: api] [Corpus: tests]
"""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from src.api import app
from src.utilities.security import verify_supabase_token

pytestmark = [pytest.mark.integration]

_FIX = Path(__file__).resolve().parents[4] / "packages" / "tac2iwxxm" / "tests" / "fixtures" / "cmo_taf_change"


@pytest.fixture
def convert_client() -> Iterator[TestClient]:
    async def _auth_user() -> dict[str, str]:
        return {"sub": "cmo-taf-change-heading-user", "aud": "test"}

    app.dependency_overrides[verify_supabase_token] = _auth_user
    client = TestClient(app)
    yield client
    app.dependency_overrides.clear()


def _post(client: TestClient, tac: str, *, lint: str = "false"):
    return client.post(
        "/api/v1/convert",
        files={
            "manual_text": (None, tac),
            "product": (None, "TAF"),
            "conversion_library_id": (None, "LIB.CONVERSION.ICAO_2025"),
            "lint": (None, lint),
            "bulletin_date": (None, "2026-06-08"),
        },
    )


def _xml(body: dict) -> str:
    results = body.get("results") or []
    if not results:
        return ""
    row = results[0]
    return row.get("content") or row.get("xml") or row.get("iwxxm_xml") or ""


@pytest.mark.parametrize(
    "name",
    [
        "ttpp_heading_tempo_missing_period.tac",
        "ttcp_heading_tempo_missing_period.tac",
        "tupj_heading_tempo_ok.tac",
        "tkpk_newline_tempo.tac",
        "tlpl_heading_prob_tempo.tac",
        "tkpn_fm_becmg.tac",
    ],
)
def test_s_api_heading_on_converts(convert_client: TestClient, name: str) -> None:
    """S / create+validation pass: heading-on TAF is not empty_bulletin."""
    tac = (_FIX / name).read_text(encoding="utf-8")
    response = _post(convert_client, tac)
    assert response.status_code == 200, response.text[:800]
    body = response.json()
    assert body.get("successful", 0) >= 1 or body.get("ok") is True
    xml = _xml(body)
    assert "iwxxm" in xml.lower() or "TAF" in xml
    assert "changeForecast" in xml or "TEMPORARY" in xml or "BECOMING" in xml or "FROM" in xml


def test_s_api_heading_off_ttpp(convert_client: TestClient) -> None:
    """S: heading-off TTPP still converts."""
    lines = (_FIX / "ttpp_heading_tempo_missing_period.tac").read_text(encoding="utf-8").splitlines()
    tac = "\n".join(lines[1:])
    response = _post(convert_client, tac)
    assert response.status_code == 200, response.text[:800]
    assert "TTPP" in _xml(response.json())


def test_f_api_heading_only_rejected(convert_client: TestClient) -> None:
    """F / create+validation fail: heading with no report → 400 empty_bulletin."""
    response = _post(convert_client, "FTCA31 TTPP 081600\n")
    assert response.status_code == 400
    detail = response.json()["detail"]
    assert detail["code"] == "empty_bulletin"


def test_s_api_tupj_change_indicators(convert_client: TestClient) -> None:
    """S: TUPJ IWXXM keeps TEMPO change indicators."""
    tac = (_FIX / "tupj_heading_tempo_ok.tac").read_text(encoding="utf-8")
    response = _post(convert_client, tac)
    assert response.status_code == 200
    xml = _xml(response.json())
    assert "TEMPORARY_FLUCTUATIONS" in xml
    assert xml.count("changeForecast") >= 2


def test_f_api_lint_flags_missing_period(convert_client: TestClient) -> None:
    """F / V-: convert with lint surfaces MISSING_CHANGE_PERIOD for TTPP."""
    tac = (_FIX / "ttpp_heading_tempo_missing_period.tac").read_text(encoding="utf-8")
    response = _post(convert_client, tac, lint="true")
    assert response.status_code == 200, response.text[:800]
    body = response.json()
    issues = body.get("issues") or []
    for row in body.get("results") or []:
        if isinstance(row, dict) and row.get("issues"):
            issues = list(issues) + list(row["issues"])
    codes = {str(i.get("code")) for i in issues if isinstance(i, dict)}
    assert "MISSING_CHANGE_PERIOD" in codes or any(
        "missing" in str(i.get("message", "")).lower() and "period" in str(i.get("message", "")).lower()
        for i in issues
        if isinstance(i, dict)
    )


def test_f_api_lint_flags_empty_tempo(convert_client: TestClient) -> None:
    """F / V-: TGPY empty TEMPO → EMPTY_CHANGE_GROUP when linting."""
    tac = (_FIX / "tgpy_empty_tempo.tac").read_text(encoding="utf-8")
    response = _post(convert_client, tac, lint="true")
    assert response.status_code == 200, response.text[:800]
    body = response.json()
    issues = body.get("issues") or []
    for row in body.get("results") or []:
        if isinstance(row, dict) and row.get("issues"):
            issues = list(issues) + list(row["issues"])
    codes = {str(i.get("code")) for i in issues if isinstance(i, dict)}
    assert "EMPTY_CHANGE_GROUP" in codes or any(
        "no forecast conditions" in str(i.get("message", "")).lower() for i in issues if isinstance(i, dict)
    )
