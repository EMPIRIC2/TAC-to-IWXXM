"""Integration tests and E2E tests at root level."""

import pathlib
import sys

import pytest
from fastapi.testclient import TestClient

# Ensure apps/backend src is importable (monorepo layout)
REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]
BACKEND_ROOT = REPO_ROOT / "apps" / "backend"
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from src.api import app  # noqa: E402
from src.utilities.security import verify_supabase_token  # noqa: E402

SAMPLE_METAR = "METAR KJFK 231751Z 18012KT 10SM FEW040 15/07 A3005"


@pytest.fixture
def client():
    """Create test client with mocked authentication."""

    async def override_verify_token():
        return {"sub": "test-user-id", "aud": "test-project"}

    app.dependency_overrides[verify_supabase_token] = override_verify_token
    client = TestClient(app)
    yield client
    app.dependency_overrides.clear()


class TestIntegrationConversion:
    """Integration tests for conversion endpoints."""

    def test_end_to_end_single_metar(self, client):
        """E2E: Convert single METAR from input to output."""
        # 1. Check health
        health_r = client.get("/health")
        assert health_r.status_code == 200
        assert health_r.json()["status"] in {"healthy", "degraded"}

        # 2. Convert METAR
        convert_r = client.post(
            "/api/v1/convert", json={"tac": SAMPLE_METAR, "product": "metar"}
        )
        assert convert_r.status_code == 200
        (report,) = convert_r.json()["reports"]
        assert "<iwxxm:METAR" in report["iwxxm"]


class TestAPIIntegration:
    """API integration tests with backend services."""

    def test_health_check_integration(self, client):
        """Test health check with actual conversion test."""
        r = client.get("/health")
        assert r.status_code == 200
        health_data = r.json()

        # Health check should test GIFTs availability
        assert "status" in health_data
        assert "version" in health_data
        assert isinstance(health_data["tac2iwxxm_available"], bool)


class TestErrorHandling:
    """Test error handling across API."""

    @pytest.mark.parametrize(
        "body",
        [
            {"files": [("files", ("empty.tac", "", "text/plain"))]},
            {"json": {"tac": "  ", "product": "metar"}},
        ],
    )
    def test_error_response_format(self, client, body):
        """Test that errors follow expected format."""
        r = client.post("/api/v1/convert", **body)
        assert r.status_code == 422
        assert set(r.json()) == {"code", "message", "hint"}
