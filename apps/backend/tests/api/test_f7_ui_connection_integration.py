"""F7 UI↔API connection-point integration (S011 / EV-008).

Mirrors shapes consumed by ``apps/frontend/src/utils/api.ts`` and
``workSessionApi.ts`` so each workbench wiring surface stays aligned with the
backend. Complements the H0i CORS tests.

Spec: docs/api-contract.md (lint-tac, decode-tac, work-sessions);
docs/test-plan.md TC-F7-002-005; connectivity-gates H0i.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from src.api import app
from src.utilities.security import verify_supabase_token

FIXTURES = Path(__file__).resolve().parents[4] / "packages" / "tac2iwxxm" / "tests" / "fixtures" / "product_matrix"
VALID_METAR = "METAR KJFK 231751Z 18012KT 10SM FEW040 15/07 A3005="
BAD_METAR_TAC = "METAR XXXX NOT_A_REAL_REPORT GARBAGE="
BROWSER_ORIGIN = "http://localhost:18000"
USER_ID = uuid4()

pytestmark = [pytest.mark.integration]


@pytest.fixture
def client() -> TestClient:
    """Authenticated TestClient matching frontend Bearer calls."""

    async def override_verify_token():
        return {"sub": str(USER_ID), "aud": "test-project"}

    app.dependency_overrides[verify_supabase_token] = override_verify_token
    test_client = TestClient(app)
    yield test_client
    app.dependency_overrides.clear()


class TestUiWorkSessionsConnection:
    """F31: long-term work sessions need sign-in; guests use browser storage."""

    def test_work_sessions_require_sign_in(self) -> None:
        guest = TestClient(app)
        created = guest.post("/api/v1/work-sessions", json={"product": "taf", "manual_tac": "TAF KJFK"})
        assert created.status_code == 401, created.text
        assert guest.get("/api/v1/work-sessions?product=metar,speci").status_code == 401


class TestUiBrowserCorsConnection:
    """UI connection: browser Origin preflight for F7 live-assist routes."""

    @pytest.fixture
    def cors_client(self, monkeypatch: pytest.MonkeyPatch) -> TestClient:
        monkeypatch.setenv("DISABLE_AUTH", "false")
        monkeypatch.setenv("METAR_CONFIG_ENV", "local")
        monkeypatch.delenv("METAR_CORS_ORIGINS", raising=False)
        monkeypatch.setenv("ENABLE_DEV_CORS_RELAXATION", "true")

        from src.utilities import security as sec

        monkeypatch.setattr(sec, "DISABLE_AUTH", False)

        async def _auth_user() -> dict[str, str]:
            return {"sub": "f7-cors-user", "aud": "test"}

        app.dependency_overrides[verify_supabase_token] = _auth_user
        client = TestClient(app)
        yield client
        app.dependency_overrides.clear()

    @pytest.mark.parametrize(
        "path",
        ["/api/v1/lint-tac", "/api/v1/decode-tac", "/api/v1/convert"],
    )
    def test_options_f7_endpoints_allow_post(self, cors_client: TestClient, path: str) -> None:
        response = cors_client.options(
            path,
            headers={
                "Origin": BROWSER_ORIGIN,
                "Access-Control-Request-Method": "POST",
            },
        )
        assert response.status_code == 200
        allow_methods = response.headers.get("access-control-allow-methods", "")
        assert "POST" in allow_methods.upper()
        allow_origin = response.headers.get("access-control-allow-origin", "")
        assert allow_origin in {BROWSER_ORIGIN, "*"}
