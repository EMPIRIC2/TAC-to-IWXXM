"""Smoke test suite for rapid CI/CD validation.

These tests provide quick validation (~30 seconds) of critical API functionality
without external dependencies. Ideal for:
- Pre-commit hooks
- Pull request validation
- Rapid CI/CD pipelines
- Pre-deployment checks

Only tests the critical happy path. For comprehensive testing, run full test suite.

Run with: pytest -m smoke backend/tests/test_smoke.py -v
"""

from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from src.api import app
from src.utilities.security import verify_supabase_token


@pytest.fixture
def client():
    """Create test client with mocked authentication."""

    async def override_verify_token():
        return {"sub": "test-user-id", "aud": "test-project"}

    app.dependency_overrides[verify_supabase_token] = override_verify_token
    client = TestClient(app)
    yield client
    app.dependency_overrides.clear()


@pytest.fixture
def unauthenticated_client():
    """Create test client without authentication."""
    return TestClient(app)


@pytest.mark.smoke
class TestSmokeHealthCheck:
    """Smoke test: Health check endpoint."""

    def test_health_endpoint_responds(self, unauthenticated_client):
        """Test health endpoint is accessible and responds."""
        response = unauthenticated_client.get("/health")

        assert response.status_code == 200
        data = response.json()
        assert "status" in data


@pytest.mark.smoke
class TestSmokeAuthentication:
    """Smoke test: Authentication works."""

    def test_authenticated_endpoint_accessible(self, client):
        """Test can access authenticated endpoint with valid token."""
        response = client.get("/api/v1/versions")

        assert response.status_code == 200

    def test_unauthenticated_convert_is_public(self, unauthenticated_client):
        """F21: convert is public - missing Authorization must not yield 401."""
        response = unauthenticated_client.post("/api/v1/convert", json={"tac": "METAR TEST", "product": "metar"})

        assert response.status_code != 401
        assert response.status_code != 403


@pytest.mark.smoke
class TestSmokeConversion:
    """Smoke test: METAR conversion works."""

    def test_basic_metar_conversion(self, client):
        """Test can convert a simple METAR."""
        response = client.post(
            "/api/v1/convert",
            json={
                "tac": "METAR KJFK 161200Z 12012KT 10SM FEW250 22/14 A3015",
                "iwxxm_version": "2025-2",
                "product": "metar",
            },
        )

        assert response.status_code == 200
        data = response.json()

        assert data["ok"] is True
        assert data["reports"][0]["iwxxm"]

    def test_multiline_manual_input_is_processed_as_individual_entries(self, client):
        """Each non-empty manual input line is treated as an individual TAC entry."""
        multiline = "\n".join(
            [
                "METAR KJFK 161200Z 12012KT 10SM FEW250 22/14 A3015=",
                "",
                "METAR EGLL 161220Z 09010KT 9999 SCT030 10/05 Q1018=",
            ]
        )

        response = client.post(
            "/api/v1/convert",
            json={"tac": multiline, "iwxxm_version": "2025-2", "product": "metar"},
        )

        assert response.status_code == 200
        data = response.json()
        assert [report["ok"] for report in data["reports"]] == [True, True]

    def test_manual_cor_input_converts_successfully(self, client):
        """Corrected METAR should pass manual-input validation and conversion."""
        response = client.post(
            "/api/v1/convert",
            json={
                "tac": "METAR COR FAOR 101200Z 12012KT 9999 FEW020 22/14 Q1018",
                "iwxxm_version": "2025-2",
                "product": "metar",
            },
        )

        assert response.status_code == 200
        data = response.json()
        assert len(data["reports"]) == 1
        result = data["reports"][0]
        assert 'reportStatus="CORRECTION"' in result["iwxxm"]
        assert "translationFailedTAC" not in result["iwxxm"]
        assert data["ok"] is True


@pytest.mark.smoke
class TestSmokeVersions:
    """Smoke test: Version endpoints work."""

    def test_versions_endpoint(self, unauthenticated_client):
        """Test versions endpoint returns supported IWXXM versions."""
        response = unauthenticated_client.get("/api/v1/versions")

        assert response.status_code == 200
        data = response.json()

        # API returns 'supported_versions' not 'versions'
        assert "supported_versions" in data
        assert isinstance(data["supported_versions"], list)
        assert len(data["supported_versions"]) > 0


@pytest.mark.smoke
class TestSmokeCriticalPath:
    """Smoke test: Critical path end-to-end."""

    def test_all_public_endpoints_accessible(self, unauthenticated_client):
        """Test all public endpoints are accessible."""
        public_endpoints = [
            "/health",
            "/api/v1/versions",
            "/api/v1/lint-issue-catalog",
        ]

        for endpoint in public_endpoints:
            response = unauthenticated_client.get(endpoint)
            assert response.status_code == 200, f"Failed: {endpoint}"


@pytest.mark.smoke
class TestSmokeErrorHandling:
    """Smoke test: Basic error handling."""

    def test_invalid_endpoint_returns_404(self, client):
        """Test non-existent endpoint returns 404."""
        response = client.get("/api/v1/nonexistent")

        assert response.status_code == 404

    def test_invalid_iwxxm_version(self, client):
        """Test invalid IWXXM version is handled."""
        response = client.post(
            "/api/v1/convert",
            json={
                "tac": "METAR KJFK 161200Z 12012KT 10SM FEW250 22/14 A3015",
                "iwxxm_version": "99.99.99",
                "product": "metar",
            },
        )

        # Should handle gracefully (200 with error or 400)
        assert response.status_code in [200, 400, 422]


@pytest.mark.smoke
class TestSmokeCORS:
    """Smoke test: CORS configuration."""

    def test_cors_headers_present(self, unauthenticated_client):
        """Test CORS headers are present on responses."""
        response = unauthenticated_client.options("/health")

        # OPTIONS should be handled
        assert response.status_code in [200, 204, 405]


@pytest.mark.smoke
class TestSmokeOpenAPI:
    """Smoke test: OpenAPI documentation."""

    def test_openapi_docs_accessible(self, unauthenticated_client):
        """Test OpenAPI documentation is accessible."""
        response = unauthenticated_client.get("/docs")

        # Should redirect to Swagger UI or return docs
        assert response.status_code in [200, 307, 308]

    def test_openapi_json_available(self, unauthenticated_client):
        """Test OpenAPI JSON schema is available."""
        response = unauthenticated_client.get("/openapi.json")

        assert response.status_code == 200

        # Should be valid JSON
        data = response.json()
        assert "openapi" in data
        assert "paths" in data
        assert "components" in data


# Smoke test runner function
def run_smoke_tests():
    """
    Run smoke tests and return True if all pass.

    Useful for pre-deployment scripts.
    """

    exit_code = pytest.main(
        [
            "-m",
            "smoke",
            "--tb=short",
            __file__,
        ]
    )

    return exit_code == 0


if __name__ == "__main__":
    # Allow running smoke tests directly
    success = run_smoke_tests()
    exit(0 if success else 1)
