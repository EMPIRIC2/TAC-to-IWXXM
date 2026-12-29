"""BUG-2026-07-15 - issue offsets of a multi-line paste.

Each METAR line is converted on its own. The issues of a report give offsets in
the ``tac`` of that report, so the page marks the failing line and not an earlier
one.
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

from src.api import app  # noqa: E402
from src.utilities.security import verify_supabase_token  # noqa: E402

LINE_GOOD = "METAR KJFK 231751Z 18012KT 10SM FEW040 15/07 A3005="
LINE_BAD = "METAR XXXX NOT_A_REAL_REPORT GARBAGE="


@pytest.fixture
def client() -> TestClient:
    async def override_verify_token():
        return {"sub": str(uuid4()), "aud": "test-project"}

    app.dependency_overrides[verify_supabase_token] = override_verify_token
    test_client = TestClient(app)
    yield test_client
    app.dependency_overrides.clear()


def test_multiline_issue_offsets_point_into_their_own_report(
    client: TestClient,
) -> None:
    response = client.post(
        "/api/v1/convert",
        json={"tac": f"{LINE_GOOD}\n{LINE_BAD}", "product": "metar"},
    )
    assert response.status_code == 200
    good, bad = response.json()["reports"]
    assert (good["ok"], good["tac"]) == (True, LINE_GOOD)
    assert (bad["ok"], bad["tac"]) == (False, LINE_BAD)
    spans = [
        (issue["start"], issue["end"])
        for issue in bad["issues"]
        if issue["start"] is not None
    ]
    assert spans, bad["issues"]
    assert all(0 <= start < end <= len(LINE_BAD) for start, end in spans), spans
