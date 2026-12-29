"""#1801 — a bulletin file with the retired ``profile`` input is refused by name.

The live gate ``tests/live/test_tc_live_f6_030_bulletin.py`` once posted
``profile=annex3`` after the alias was removed. The API has no profile inputs, so
any ``profile`` is refused and the same bulletin converts without it.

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


def _post_bulletin(client: TestClient, **inputs: str):
    return client.post(
        "/api/v1/convert",
        files={
            "files": (
                "metar_multi_ahl_bulletin.txt",
                BULLETIN_FIXTURE.read_bytes(),
                "text/plain",
            )
        },
        data={"product": "metar", **inputs},
    )


@pytest.mark.parametrize("profile", ["annex3", "ICAO_2025"])
def test_bug_2026_12_07_profile_input_is_refused(
    client: TestClient, profile: str
) -> None:
    response = _post_bulletin(client, profile=profile)
    assert response.status_code == 422, response.text[:400]
    assert response.json()["code"] == "unknown_input"
    assert "profile" in response.json()["message"]


def test_bug_2026_12_07_bulletin_file_converts(client: TestClient) -> None:
    response = _post_bulletin(client)
    assert response.status_code == 200, response.text[:400]
    reports = response.json()["reports"]
    assert len(reports) == 2
    assert all(report["iwxxm"] for report in reports)
