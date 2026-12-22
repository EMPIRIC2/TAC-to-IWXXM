"""TC-VAL-STRICT-013: ``POST /api/v1/convert`` passes on the left-out VONA duration.

Spec: docs/test-plan.csv TC-VAL-STRICT-013.
[Corpus: product §F32] [Corpus: api] [Corpus: tests]
"""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from src import api as api_module
from src.utilities.security import verify_supabase_token

REPO = Path(__file__).resolve().parents[4]
VONA = REPO / "packages" / "tac2iwxxm" / "tests" / "fixtures" / "annex3_golden" / "vona_a7_1.tac"


@pytest.fixture
def client():
    async def override_verify_token():
        return {"sub": "test-user", "aud": "test-aud"}

    api_module.app.dependency_overrides[verify_supabase_token] = override_verify_token
    yield TestClient(api_module.app)
    api_module.app.dependency_overrides.clear()


def test_tc_val_strict_013_convert_api_reports_left_out_duration(client: TestClient) -> None:
    tac = VONA.read_text(encoding="utf-8").replace("DUR:\t\t\tNIL", "DUR:\t\t\tONGOING")
    assert "ONGOING" in tac
    response = client.post(
        "/api/v1/convert",
        files={"manual_text": (None, tac), "product": (None, "vona"), "iwxxm_version": (None, "2025-2")},
    )
    assert response.status_code == 200, response.text[:500]
    body = response.json()
    assert "VolcanoObservatoryNoticeForAviation" in body["results"][0]["content"]
    (note,) = [issue for issue in body["issues"] if issue["code"] == "VONA_DUR_UNREADABLE"]
    assert note["severity"] == "warning"
    assert '"ONGOING"' in note["message"]
