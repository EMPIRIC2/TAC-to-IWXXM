"""Live API health check suite for production monitoring.

This test suite performs real HTTP requests to a deployed API instance
to verify endpoint availability and basic functionality. Suitable for:
- Continuous monitoring in production
- Pre-deployment smoke testing
- Post-deployment verification
- CI/CD health checks

Configuration via environment variables:
- LIVE_API_URL: Base URL of deployed API (required)
- ADMIN_EMAIL / ADMIN_PASSWORD: Credentials for runtime JWT via Supabase GoTrue
- LIVE_API_TIMEOUT: Request timeout in seconds (default: 30)

Run with: pytest -m live_api backend/tests/test_live_api_health.py -v

Skip with: pytest -m "not live_api"
"""

import os
import sys
from datetime import datetime
from pathlib import Path

import httpx
import pytest

_REPO_ROOT = Path(__file__).resolve().parents[4]
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from tests.live_fixtures import live_api_base

# Configuration
LIVE_API_URL = live_api_base()
LIVE_API_TIMEOUT = int(os.getenv("LIVE_API_TIMEOUT", "30"))
# Render free tier can cold-start during concurrent probes
CONCURRENT_HEALTH_THRESHOLD = float(os.getenv("LIVE_CONCURRENT_HEALTH_THRESHOLD", "30"))

# Performance thresholds (seconds)
HEALTH_CHECK_THRESHOLD = 2.0
VERSION_CHECK_THRESHOLD = 2.0
CONVERSION_THRESHOLD = 5.0
VALIDATION_THRESHOLD = 10.0
REPORT_THRESHOLD = 1.0

_FIXTURES = _REPO_ROOT / "packages" / "tac2iwxxm" / "tests" / "fixtures"
# One example of each report type.
REPORT_FILES = {
    **{
        name: _FIXTURES / "product_matrix" / f"{name}_basic.tac"
        for name in ("metar", "speci", "taf", "sigmet", "airmet", "vaa", "tca")
    },
    "swxa": _FIXTURES / "annex3_golden" / "swxa_a7_3.tac",
    "vona": _FIXTURES / "vona" / "vona_vertical_extent_accept.tac",
}

LIVE_CONVERT_PAYLOAD = {
    "tac": "METAR KJFK 161200Z 12012KT 10SM FEW250 22/14 A3015 RMK AO2 SLP210",
    "iwxxm_version": "2025-2",
    "product": "metar",
}


class TestLiveAPIHealth:
    """Live API health check tests."""

    @pytest.mark.live_api
    @pytest.mark.asyncio
    async def test_health_endpoint(self, live_client_public):
        """Test /health endpoint responds successfully."""
        start_time = datetime.now()
        response = await live_client_public.get("/health")
        duration = (datetime.now() - start_time).total_seconds()

        assert response.status_code == 200, f"Health check failed: {response.text}"

        data = response.json()
        assert "status" in data
        assert data["status"] in ["healthy", "ok"]

        # Performance check
        assert duration < HEALTH_CHECK_THRESHOLD, f"Health check too slow: {duration:.2f}s > {HEALTH_CHECK_THRESHOLD}s"

    @pytest.mark.live_api
    @pytest.mark.asyncio
    async def test_health_check_structure(self, live_client_public):
        """Test health endpoint returns expected structure."""
        response = await live_client_public.get("/health")
        data = response.json()

        # Should contain status and GIFTs availability
        assert "status" in data
        assert "tac2iwxxm_available" in data or "message" in data

    @pytest.mark.live_api
    @pytest.mark.asyncio
    async def test_versions_endpoint(self, live_client_public):
        """Test /api/v1/versions endpoint returns supported versions."""
        start_time = datetime.now()
        response = await live_client_public.get("/api/v1/versions")
        duration = (datetime.now() - start_time).total_seconds()

        assert response.status_code == 200
        data = response.json()

        assert "supported_versions" in data
        assert isinstance(data["supported_versions"], list)
        assert len(data["supported_versions"]) > 0

        version_ids = [v["version"] for v in data["supported_versions"]]
        assert "2025-2" in version_ids

        # Performance check
        assert duration < VERSION_CHECK_THRESHOLD


class TestLiveAPIAuthentication:
    """Test authenticated endpoints (runtime JWT from login fixture)."""

    @pytest.mark.live_api
    @pytest.mark.asyncio
    async def test_work_sessions_with_runtime_jwt(self, live_client, verify_live_api_configured):
        """JWT from GoTrue authorizes work-sessions (F31; /auth/me removed)."""
        response = await live_client.get("/api/v1/work-sessions")
        assert response.status_code == 200, response.text
        data = response.json()
        assert "items" in data or isinstance(data, list)

    @pytest.mark.live_api
    @pytest.mark.asyncio
    async def test_convert_endpoint_authenticated(self, live_client, verify_live_api_configured):
        """Test /api/v1/convert endpoint with authentication."""
        start_time = datetime.now()
        response = await live_client.post("/api/v1/convert", json=LIVE_CONVERT_PAYLOAD)
        duration = (datetime.now() - start_time).total_seconds()

        assert response.status_code == 200, f"Conversion failed: {response.text}"

        data = response.json()
        assert data["ok"] is True, data
        (report,) = data["reports"]
        assert report["ok"] is True, report["issues"]
        assert "<iwxxm:METAR" in (report["iwxxm"] or "")

        # Performance check
        assert duration < CONVERSION_THRESHOLD, f"Conversion too slow: {duration:.2f}s > {CONVERSION_THRESHOLD}s"

    @pytest.mark.live_api
    @pytest.mark.asyncio
    async def test_convert_endpoint_without_auth(self, verify_live_api_configured):
        """Test convert endpoint rejects unauthenticated requests when auth is enabled."""
        payload = {
            "tac": "METAR KJFK 161200Z 12012KT 10SM FEW250 22/14 A3015",
            "iwxxm_version": "2025-2",
            "product": "metar",
        }
        async with httpx.AsyncClient(base_url=LIVE_API_URL.rstrip("/"), timeout=LIVE_API_TIMEOUT) as client:
            response = await client.post("/api/v1/convert", json=payload)

            if response.status_code == 200:
                pytest.skip("Auth disabled on target stack (unauthenticated convert succeeded)")
            assert response.status_code == 401, (
                f"Expected 401 for unauthenticated convert, got {response.status_code}: {response.text}"
            )


class TestLiveAPIPerformance:
    """Performance and load testing for live API."""

    @pytest.mark.live_api
    @pytest.mark.asyncio
    @pytest.mark.slow
    async def test_concurrent_health_checks(self, verify_live_api_configured):
        """Test API handles concurrent health check requests."""
        import asyncio

        async def health_check():
            async with httpx.AsyncClient(base_url=LIVE_API_URL, timeout=LIVE_API_TIMEOUT) as client:
                response = await client.get("/health")
                return response.status_code

        # Run 10 concurrent health checks
        start_time = datetime.now()
        results = await asyncio.gather(*[health_check() for _ in range(10)])
        duration = (datetime.now() - start_time).total_seconds()

        # All should succeed
        assert all(status == 200 for status in results)

        # Render cold-start can stall one concurrent probe on free tier
        assert duration < CONCURRENT_HEALTH_THRESHOLD, (
            f"Concurrent requests too slow: {duration:.2f}s > {CONCURRENT_HEALTH_THRESHOLD}s"
        )

    @pytest.mark.live_api
    @pytest.mark.asyncio
    @pytest.mark.slow
    async def test_multiple_conversions_sequential(self, live_client, verify_live_api_configured):
        """Test multiple sequential conversions."""
        test_metars = [
            "METAR KJFK 161200Z 12012KT 10SM FEW250 22/14 A3015",
            "METAR EGLL 161200Z 27015KT 9999 FEW040 18/12 Q1015",
            "METAR RJTT 161200Z 09008KT 10SM FEW030 20/15 A2995",
        ]

        start_time = datetime.now()
        for metar in test_metars:
            response = await live_client.post(
                "/api/v1/convert",
                json={"tac": metar, "iwxxm_version": "2025-2", "product": "metar"},
            )
            assert response.status_code == 200

        duration = (datetime.now() - start_time).total_seconds()
        avg_duration = duration / len(test_metars)

        # Average should be reasonable
        assert avg_duration < CONVERSION_THRESHOLD


class TestLiveAPIErrorHandling:
    """Test error handling in live API."""

    @pytest.mark.live_api
    @pytest.mark.asyncio
    async def test_invalid_endpoint_returns_404(self, live_client_public):
        """Test accessing non-existent endpoint returns 404."""
        response = await live_client_public.get("/api/v1/nonexistent")

        assert response.status_code == 404

    @pytest.mark.live_api
    @pytest.mark.asyncio
    async def test_malformed_request_returns_400(self, live_client, verify_live_api_configured):
        """Test malformed request returns 400."""
        response = await live_client.post("/api/v1/convert", json={"invalid_field": "value"})

        # Should return 400 or 422 for validation error
        assert response.status_code in [400, 422]

    @pytest.mark.live_api
    @pytest.mark.asyncio
    async def test_invalid_metar_handled_gracefully(self, live_client, verify_live_api_configured):
        """A report that cannot be converted is a 200 answer with ok false (TC-API-004)."""
        response = await live_client.post("/api/v1/convert", json={"tac": "INVALID METAR STRING", "product": "metar"})

        assert response.status_code == 200, response.text
        data = response.json()
        assert data["ok"] is False, data
        (report,) = data["reports"]
        assert report["ok"] is False, report
        assert report["stopped_at"], report
        assert any(issue["severity"] == "error" for issue in report["issues"]), report


class TestLiveAPIAvailability:
    """Test API availability and uptime monitoring."""

    @pytest.mark.live_api
    @pytest.mark.asyncio
    async def test_api_is_reachable(self, verify_live_api_configured):
        """Test API is reachable at configured URL."""
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                response = await client.get(f"{LIVE_API_URL}/health")
                assert response.status_code == 200
        except httpx.ConnectError:
            pytest.fail(f"Cannot connect to API at {LIVE_API_URL}")
        except httpx.TimeoutException:
            pytest.fail(f"API at {LIVE_API_URL} timed out")

    @pytest.mark.live_api
    @pytest.mark.asyncio
    async def test_api_returns_valid_json(self, live_client_public):
        """Test API returns valid JSON responses."""
        response = await live_client_public.get("/health")

        assert response.status_code == 200

        # Should be able to parse as JSON
        try:
            data = response.json()
            assert isinstance(data, dict)
        except ValueError:
            pytest.fail("API did not return valid JSON")

    @pytest.mark.live_api
    @pytest.mark.asyncio
    async def test_api_cors_headers(self, live_client_public):
        """Test API returns appropriate CORS headers."""
        response = await live_client_public.options("/health")

        # Should handle OPTIONS request (some routes return 405 on /health)
        assert response.status_code in [200, 204, 405]

        # May have CORS headers
        # This is informational, not a failure
        if "access-control-allow-origin" in response.headers:
            print(f"CORS enabled: {response.headers['access-control-allow-origin']}")


class TestLiveAPIMonitoring:
    """Tests for continuous monitoring and alerting."""

    @pytest.mark.live_api
    @pytest.mark.asyncio
    async def test_critical_path_health(self, live_client_public, verify_live_api_configured):
        """Test critical path: health and version (no auth required)."""
        endpoints = [
            ("/health", "Health Check"),
            ("/api/v1/versions", "Version Info"),
        ]

        failures = []
        for endpoint, name in endpoints:
            try:
                response = await live_client_public.get(endpoint)
                if response.status_code != 200:
                    failures.append(f"{name} ({endpoint}): Status {response.status_code}")
            except Exception as e:
                failures.append(f"{name} ({endpoint}): {e!s}")

        assert len(failures) == 0, f"Critical path failures: {', '.join(failures)}"

    @pytest.mark.live_api
    @pytest.mark.asyncio
    async def test_response_times_acceptable(self, live_client_public):
        """Test all public endpoints respond within acceptable time."""
        endpoints = [
            ("/health", HEALTH_CHECK_THRESHOLD),
            ("/api/v1/versions", VERSION_CHECK_THRESHOLD),
        ]

        slow_endpoints = []
        for endpoint, threshold in endpoints:
            start_time = datetime.now()
            response = await live_client_public.get(endpoint)
            duration = (datetime.now() - start_time).total_seconds()

            if duration > threshold:
                slow_endpoints.append(f"{endpoint}: {duration:.2f}s > {threshold}s")

        assert len(slow_endpoints) == 0, f"Slow endpoints: {', '.join(slow_endpoints)}"

    @pytest.mark.live_api
    @pytest.mark.asyncio
    @pytest.mark.parametrize("product", REPORT_FILES)
    async def test_tc_speed_006_each_report_type_takes_under_one_second(self, live_client_public, product):
        """The server checks, decodes and converts each report type in under one second.

        The time is the time to the first byte. The best of three tries counts, because one try
        also measures the network and the other work of the machine.
        """
        body = {"tac": REPORT_FILES[product].read_text(encoding="utf-8"), "product": product}
        for route in ("lint-tac", "decode-tac", "convert"):
            times = []
            for _ in range(3):
                response = await live_client_public.post(f"/api/v1/{route}", json=body)
                assert response.status_code == 200, response.text
                times.append(response.elapsed.total_seconds())
            assert min(times) < REPORT_THRESHOLD, f"{route} {product}: {times}"
