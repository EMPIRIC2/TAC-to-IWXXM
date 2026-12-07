"""#1801 — convert-bulletin rejects the retired ``annex3`` alias, accepts ICAO_2025.

PR #1738 (EV-1025) removed the ``annex3`` / ``iwxxm_us`` wire aliases after the
2026-10-31 deprecation window. The live gate
``tests/live/test_tc_live_f6_030_bulletin.py`` still posted ``profile=annex3``
and failed on staging and prod with HTTP 400 ``invalid_semantic_profile``. The
server is correct; this module pins both directions so the retired alias stays
rejected and the canonical id keeps converting.

Trace: F6 / TC-LIVE-F6-030 / EV-1025. Issue: #1801.

[Corpus: tests] [Corpus: api] [Corpus: product §F6]
"""

from __future__ import annotations

import sys
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[3]
BACKEND_ROOT = ROOT / "apps" / "backend"
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from src import api as api_module  # noqa: E402
from src.utilities.security import verify_supabase_token  # noqa: E402

BULLETIN_FIXTURE = ROOT / "tests" / "fixtures" / "live" / "metar_multi_ahl_bulletin.txt"


@pytest.fixture
def client() -> TestClient:
    async def override_verify_token():
        return {"sub": str(uuid4()), "aud": "test-project"}

    api_module.app.dependency_overrides[verify_supabase_token] = override_verify_token
    test_client = TestClient(api_module.app, raise_server_exceptions=False)
    yield test_client
    api_module.app.dependency_overrides.clear()


def _post_bulletin(client: TestClient, **profile_fields: str):
    bulletin = BULLETIN_FIXTURE.read_bytes()
    files = {
        "files": ("metar_multi_ahl_bulletin.txt", bulletin, "text/plain"),
        "product": (None, "METAR"),
        "iwxxm_version": (None, "2025-2"),
        "lint": (None, "false"),
    }
    files.update({key: (None, value) for key, value in profile_fields.items()})
    return client.post("/api/v1/convert-bulletin", files=files)


def test_bug_2026_12_07_retired_annex3_alias_returns_400(client: TestClient) -> None:
    """``profile=annex3`` is no longer a valid wire value (EV-1025)."""
    response = _post_bulletin(client, profile="annex3")
    assert response.status_code == 400, response.text[:400]
    detail = response.json()["detail"]
    assert detail["code"] == "invalid_semantic_profile"
    assert "annex3" in detail["message"]


def test_bug_2026_12_07_canonical_conversion_library_returns_200(
    client: TestClient,
) -> None:
    """The live gate's replacement field converts the same bulletin."""
    response = _post_bulletin(client, conversion_library_id="LIB.CONVERSION.ICAO_2025")
    assert response.status_code == 200, response.text[:400]
    body = response.json()
    assert isinstance(body, dict)
    assert "results" in body or "reports" in body


def test_bug_2026_12_07_canonical_profile_id_returns_200(client: TestClient) -> None:
    """Deprecated ``profile`` field still accepts the canonical id ICAO_2025."""
    response = _post_bulletin(client, profile="ICAO_2025")
    assert response.status_code == 200, response.text[:400]
