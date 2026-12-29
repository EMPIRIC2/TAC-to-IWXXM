"""TC-VAL-STRICT-024: ``POST /api/v1/convert`` says whether the conversion was complete.

Spec: docs/test-plan.csv TC-VAL-STRICT-024.
[Corpus: product §F6] [Corpus: api] [Corpus: tests]
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from src import api as api_module
from src.utilities.security import verify_supabase_token

METAR = "METAR TTPP 111800Z 09012KT 9999 FEW022 31/24 Q1013 NOSIG="


@pytest.fixture
def client():
    async def override_verify_token():
        return {"sub": "test-user", "aud": "test-aud"}

    api_module.app.dependency_overrides[verify_supabase_token] = override_verify_token
    yield TestClient(api_module.app)
    api_module.app.dependency_overrides.clear()


@pytest.mark.parametrize(
    ("tac", "complete", "lost"),
    [(METAR, True, []), (METAR.replace("NOSIG", "NOISG"), False, ['METAR text "NOISG" is not in the IWXXM.'])],
)
def test_tc_val_strict_024_convert_api_says_complete(
    client: TestClient, tac: str, complete: bool, lost: list[str]
) -> None:
    response = client.post("/api/v1/convert", json={"tac": tac, "product": "metar"})
    assert response.status_code == 200, response.text[:500]
    body = response.json()["reports"][0]
    assert body["complete"] is complete
    assert body["iwxxm"]
    assert [i["message"] for i in body["issues"] if i["code"] == "TAC_GROUP_NOT_CONVERTED"] == lost
