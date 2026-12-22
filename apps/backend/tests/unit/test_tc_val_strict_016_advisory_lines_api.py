"""TC-VAL-STRICT-016: ``POST /api/v1/convert`` passes on the VAA and TCA text that was left out.

Spec: docs/test-plan.csv TC-VAL-STRICT-016.
[Corpus: product §F26] [Corpus: product §F27] [Corpus: api] [Corpus: tests]
"""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from src import api as api_module
from src.utilities.security import verify_supabase_token

REPO = Path(__file__).resolve().parents[4]
FIXTURES = REPO / "packages" / "tac2iwxxm" / "tests" / "fixtures" / "advisory_lines"


@pytest.fixture
def client():
    async def override_verify_token():
        return {"sub": "test-user", "aud": "test-aud"}

    api_module.app.dependency_overrides[verify_supabase_token] = override_verify_token
    yield TestClient(api_module.app)
    api_module.app.dependency_overrides.clear()


@pytest.mark.parametrize(
    ("name", "product", "old", "new", "quoted"),
    [
        ("vaa_montreal_cobb_segment", "vaa", "+6 HR: NOT AVBL", "+6 HR: ASH DISPERSING", '"ASH DISPERSING"'),
        ("tca_darwin_narelle", "tca", "+6HR:  30KT", "+6HR:  30KT GUST 45KT", '"30KT GUST 45KT"'),
    ],
)
def test_tc_val_strict_016_convert_api_reports_left_out_line(
    client: TestClient, name: str, product: str, old: str, new: str, quoted: str
) -> None:
    tac = (FIXTURES / f"{name}.tac").read_text(encoding="utf-8")
    assert old in tac
    response = client.post(
        "/api/v1/convert",
        files={
            "manual_text": (None, tac.replace(old, new)),
            "product": (None, product),
            "iwxxm_version": (None, "2025-2"),
        },
    )
    assert response.status_code == 200, response.text[:500]
    (note,) = [issue for issue in response.json()["issues"] if issue["code"].endswith("_LINE_UNREADABLE")]
    assert note["code"] == f"{product.upper()}_LINE_UNREADABLE"
    assert note["severity"] == "warning"
    assert quoted in note["message"]
