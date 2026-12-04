"""API integration - CMO wind variation / TREND / min-vis / missing-vis (T026-T068).

[Corpus: product §F9] [Corpus: product §F15] [Corpus: api] [Corpus: tests]
"""

from __future__ import annotations

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from src.api import app
from src.utilities.security import verify_supabase_token

pytestmark = [pytest.mark.integration]


@pytest.fixture
def smoke_client() -> Iterator[TestClient]:
    async def _auth_user() -> dict[str, str]:
        return {"sub": "cmo-wind-trend-vis-user", "aud": "test"}

    app.dependency_overrides[verify_supabase_token] = _auth_user
    client = TestClient(app)
    yield client
    app.dependency_overrides.clear()


def _post(client: TestClient, path: str, fields: dict[str, str]):
    return client.post(path, files={k: (None, v) for k, v in fields.items()})


def test_api_lint_t065_missing_visibility(smoke_client: TestClient) -> None:
    """Validation fail: TEMPO-only vis → MISSING_VISIBILITY on /lint-tac."""
    tac = "METAR TTPP 081500Z 09010KT FEW018 30/24 Q1013 TEMPO 2000="
    response = _post(
        smoke_client,
        "/api/v1/lint-tac",
        {"manual_text": tac, "product": "METAR"},
    )
    assert response.status_code == 200
    payload = response.json()
    codes = {issue.get("code") for issue in payload.get("issues") or []}
    assert "MISSING_VISIBILITY" in codes


def test_api_convert_t026_wind_variation(smoke_client: TestClient) -> None:
    """Success: wind sector extremes present in convert XML."""
    tac = "METAR TTPP 072100Z 12008KT 070V160 7000 FEW024 31/24 Q1012 NOSIG="
    response = _post(
        smoke_client,
        "/api/v1/convert",
        {
            "manual_text": tac,
            "product": "METAR",
            "iwxxm_version": "2025-2",
            "bulletin_date": "2026-10-07",
            "lint": "false",
            "validate_output": "false",
        },
    )
    assert response.status_code == 200
    payload = response.json()
    xml = (payload.get("results") or [{}])[0].get("content") or ""
    assert "extremeClockwiseWindDirection" in xml
    assert "extremeCounterClockwiseWindDirection" in xml


def test_api_convert_t031_tempo_tsra_trend(smoke_client: TestClient) -> None:
    """Success: TEMPO TSRA in trendForecast; min-vis direction encoded."""
    tac = "SPECI TBPB 251705Z 08013G26KT 9999 2000NE SHRA VCSH BKN010CB BKN012 28/26 Q1016 TEMPO TSRA="
    response = _post(
        smoke_client,
        "/api/v1/convert",
        {
            "manual_text": tac,
            "product": "SPECI",
            "iwxxm_version": "2025-2",
            "bulletin_date": "2026-10-25",
            "lint": "false",
            "validate_output": "false",
        },
    )
    assert response.status_code == 200
    payload = response.json()
    xml = (payload.get("results") or [{}])[0].get("content") or ""
    assert 'changeIndicator="TEMPORARY_FLUCTUATIONS"' in xml
    assert "4678/TSRA" in xml
    assert "minimumVisibility" in xml
    assert "minimumVisibilityDirection" in xml


def test_api_soft_preview_t065_fails(smoke_client: TestClient) -> None:
    """Validation fail soft-preview: MISSING_VISIBILITY + ok false."""
    tac = "METAR TTPP 081500Z 09010KT FEW018 30/24 Q1013 TEMPO 2000="
    response = _post(
        smoke_client,
        "/api/v1/convert",
        {
            "manual_text": tac,
            "product": "METAR",
            "iwxxm_version": "2025-2",
            "bulletin_date": "2026-10-08",
            "preview": "true",
            "lint": "true",
            "validate_output": "false",
        },
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload.get("ok") is False
    codes = {issue.get("code") for issue in payload.get("issues") or []}
    assert "MISSING_VISIBILITY" in codes


def test_api_convert_tempo_slash_vis_not_observable(smoke_client: TestClient) -> None:
    """Success (#1562): TEMPO-only //// keeps notObservable in convert XML."""
    tac = "METAR KJFK 231751Z AUTO 18012KT FEW040 15/07 A3005 TEMPO ////="
    response = _post(
        smoke_client,
        "/api/v1/convert",
        {
            "manual_text": tac,
            "product": "METAR",
            "iwxxm_version": "2025-2",
            "bulletin_date": "2026-11-23",
            "lint": "false",
            "validate_output": "false",
        },
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload.get("successful") == 1
    xml = (payload.get("results") or [{}])[0].get("content") or ""
    assert '<iwxxm:visibility xsi:nil="true" nilReason="http://codes.wmo.int/common/nil/notObservable"/>' in xml
    assert '<iwxxm:visibility xsi:nil="true" nilReason="http://codes.wmo.int/common/nil/missing"/>' not in xml
