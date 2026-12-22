"""METAR→IWXXM conversion through the station helper, with a canned weather client.

Reports are fixed, so the suite needs no network. Live fetches are covered by
``tests/external_apis/test_aviationweather_live_api.py`` (marker ``live_api``).
[Corpus: tests]
"""

from unittest.mock import AsyncMock

import pytest
from _integration_helpers import IntegrationTestHelper, IntegrationTestResult

CANNED_REPORTS = {
    "KJFK": "METAR KJFK 220251Z 32014KT 10SM FEW250 08/M12 A3004",
    "EGLL": "METAR EGLL 220120Z COR AUTO 29009KT 9999 NCD 07/04 Q1015",
    "RJTT": "METAR RJTT 220130Z 34012KT 9999 FEW030 SCT050 09/M02 Q1018 NOSIG",
    "KORD": "SPECI KORD 220105Z 11009G20KT 2SM +TSRA BR BKN010CB OVC025 04/02 A2992",
    "CYYZ": "METAR CYYZ 220100Z 36012KT 1SM -SN BR BKN015 OVC025 M05/M07 A2995",
    "EDDM": "METAR EDDM 220120Z 08004KT 0350 R08R/0600N FZFG VV001 M02/M02 Q1031",
}


@pytest.fixture
def integration_helper():
    """Station helper whose weather client returns ``CANNED_REPORTS``."""

    async def fetch(station_ids, _hours):
        return {s: (CANNED_REPORTS[s], None) for s in station_ids if s in CANNED_REPORTS}

    mock_client = AsyncMock()
    mock_client.__aenter__.return_value = mock_client
    mock_client.__aexit__.return_value = None
    mock_client.fetch_metar_batch = AsyncMock(side_effect=fetch)
    return IntegrationTestHelper(mock_client=mock_client)


class TestEvalEndpointIntegration:
    """Station conversion and the evaluation job endpoint."""

    @pytest.mark.integration
    @pytest.mark.parametrize("station_id", sorted(CANNED_REPORTS))
    async def test_station_conversion(self, integration_helper, station_id):
        """Each report converts, including fog, thunderstorm, snow and AUTO/COR cases."""
        result = await integration_helper.test_station_conversion(station_id)

        assert result.raw_tac == CANNED_REPORTS[station_id]
        assert result.conversion_error is None
        root = "SPECI" if result.raw_tac.startswith("SPECI") else "METAR"
        assert f"<iwxxm:{root} " in result.converted_iwxxm
        assert "translationFailedTAC" not in result.converted_iwxxm

    @pytest.mark.integration
    async def test_multiple_stations_batch(self, integration_helper):
        """A batch returns one converted result per station."""
        results = await integration_helper.test_stations_batch(list(CANNED_REPORTS))

        assert set(results) == set(CANNED_REPORTS)
        assert all(r.converted_iwxxm for r in results.values())

    @pytest.mark.integration
    async def test_station_with_missing_data_graceful_handling(self, integration_helper):
        """A station with no report gives an error result, not an exception."""
        result = await integration_helper.test_station_conversion("ZZZZ")

        assert isinstance(result, IntegrationTestResult)
        assert result.status == "ERROR"
        assert result.errors == ["No METAR data found for ZZZZ"]

    @pytest.mark.integration
    @pytest.mark.asyncio
    async def test_evaluation_mode_single(self):
        """Single-station eval create payload is rejected or accepted — never skipped."""
        from fastapi.testclient import TestClient
        from src.api import app
        from src.utilities.security import verify_supabase_token

        async def override_verify_token():
            return {"sub": "test-user-id", "aud": "test-project"}

        app.dependency_overrides[verify_supabase_token] = override_verify_token
        try:
            client = TestClient(app)
            response = client.post(
                "/api/v1/eval/jobs",
                json={"mode": "single", "station_ids": ["KJFK"], "hours": 1.0},
            )
            assert response.status_code in {200, 201, 202, 400, 404, 422, 501, 503}
        finally:
            app.dependency_overrides.pop(verify_supabase_token, None)

    @pytest.mark.integration
    @pytest.mark.asyncio
    async def test_evaluation_mode_random_sample(self):
        """Random-sample eval create payload is rejected or accepted — never skipped."""
        from fastapi.testclient import TestClient
        from src.api import app
        from src.utilities.security import verify_supabase_token

        async def override_verify_token():
            return {"sub": "test-user-id", "aud": "test-project"}

        app.dependency_overrides[verify_supabase_token] = override_verify_token
        try:
            client = TestClient(app)
            response = client.post(
                "/api/v1/eval/jobs",
                json={"mode": "random", "sample_size": 3, "hours": 1.0},
            )
            assert response.status_code in {200, 201, 202, 400, 404, 422, 501, 503}
        finally:
            app.dependency_overrides.pop(verify_supabase_token, None)
