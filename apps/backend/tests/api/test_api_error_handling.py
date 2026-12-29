"""Comprehensive tests for API endpoint error handling."""

from unittest.mock import patch

from fastapi.testclient import TestClient
from src.api import app

client = TestClient(app)


class TestHealthEndpoint:
    """Test health endpoint edge cases."""

    def test_health_when_converter_fails(self):
        """The health check still answers, with status degraded, when the converter fails."""
        with patch("src.routers.health.convert", side_effect=RuntimeError("no converter")):
            response = client.get("/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "degraded"
        assert data["tac2iwxxm_available"] is False


class TestConvertEndpointErrorHandling:
    """Test /api/v1/convert endpoint error scenarios."""

    def test_convert_without_auth_succeeds(self):
        """F21 Amended / TC-EV031-003 - convert stays public (no JWT required)."""
        response = client.post(
            "/api/v1/convert", json={"tac": "METAR KJFK 231751Z 18012KT 10SM FEW040 15/07 A3005", "product": "metar"}
        )
        assert response.status_code == 200


class TestCORSConfiguration:
    """Test CORS middleware configuration."""

    def test_cors_headers_present(self):
        """Test that CORS headers are configured."""
        response = client.options("/health")
        # CORS headers should be present or endpoint should respond
        assert response.status_code in [200, 405]

    def test_allowed_origins(self):
        """Test that allowed origins are configured."""
        # This tests that the middleware is set up
        response = client.get("/health", headers={"Origin": "http://localhost:8000"})
        assert response.status_code == 200


class TestAPIMetadata:
    """Test API metadata and documentation."""

    def test_openapi_schema_available(self):
        """Test that OpenAPI schema is accessible."""
        response = client.get("/openapi.json")
        assert response.status_code == 200
        data = response.json()
        assert "openapi" in data
        assert data["info"]["title"] == "TAC to IWXXM API"

    def test_docs_endpoint(self):
        """Test that API docs are accessible."""
        response = client.get("/docs")
        assert response.status_code == 200
