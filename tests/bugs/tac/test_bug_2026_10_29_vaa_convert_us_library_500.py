"""BUG-2026-10-29 — VAA convert with US_FAA_NWS libraries must not 500.

Staging browser Convert of Tokyo VA Advisory (product=VAA) with
``LIB.CONVERSION.US_FAA_NWS`` (and sibling library ids) returned opaque HTTP 500
because default-on pre-convert lint used emit profile ``iwxxm_us``, which is N/A
for VAA.

[Corpus: product §F6] [Corpus: product §F10] [Corpus: api] [Corpus: tests]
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

VAA_TOKYO = (
    ROOT / "packages/tac2iwxxm/tests/fixtures/profiles/JP_JMA/VAA/valid/vaa_tokyo.tac"
).read_text(encoding="utf-8")


@pytest.fixture
def client() -> TestClient:
    async def override_verify_token():
        return {"sub": str(uuid4()), "aud": "test-project"}

    api_module.app.dependency_overrides[verify_supabase_token] = override_verify_token
    # Match staging: unhandled convert errors become HTTP 500 (not TestClient re-raise).
    test_client = TestClient(api_module.app, raise_server_exceptions=False)
    yield test_client
    api_module.app.dependency_overrides.clear()


def test_bug_2026_10_29_vaa_converts_and_us_library_is_refused(
    client: TestClient,
) -> None:
    """The library inputs are gone and refused by name; VAA converts."""
    body = {"tac": VAA_TOKYO, "product": "vaa"}
    refused = client.post(
        "/api/v1/convert",
        json={**body, "conversion_library_id": "LIB.CONVERSION.US_FAA_NWS"},
    )
    assert refused.status_code == 422, refused.text[:800]
    assert refused.json()["code"] == "unknown_input"
    assert "conversion_library_id" in refused.json()["message"]

    response = client.post("/api/v1/convert", json=body)
    assert response.status_code == 200, response.text[:800]
    (report,) = response.json()["reports"]
    assert "VolcanicAshAdvisory" in report["iwxxm"]


def test_bug_2026_10_29_effective_lint_profile_falls_back_for_vaa() -> None:
    """US emit profile must resolve to annex3 lint for VAA (N/A national lint)."""
    from tac_validate.profiles import effective_lint_profile

    assert effective_lint_profile("iwxxm_us", "VAA") == "annex3"
    assert effective_lint_profile("iwxxm_us", "METAR") == "iwxxm_us"
