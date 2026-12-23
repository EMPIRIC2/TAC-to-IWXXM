"""TC-VAL-STRICT-024: ``POST /api/v1/convert`` says whether the conversion was complete.

Spec: docs/test-plan.csv TC-VAL-STRICT-024.
[Corpus: product §F6] [Corpus: api] [Corpus: tests]
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from src import api as api_module
from src.models.conversion import ConversionIssue, ConversionIssueSeverity, ConversionResponse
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
    response = client.post("/api/v1/convert", files={"manual_text": (None, tac), "product": (None, "metar")})
    assert response.status_code == 200, response.text[:500]
    body = response.json()
    assert body["complete"] is complete
    assert body["results"][0]["content"]
    assert [i["message"] for i in body["issues"] if i["code"] == "TAC_GROUP_NOT_CONVERTED"] == lost


@pytest.mark.parametrize(
    ("errors", "code", "complete"),
    [
        ([], None, True),
        ([], "NOSIG_PRESENT", True),
        ([], "TAC_TEXT_LEFT_OUT", False),
        ([], "TAC_GROUP_NOT_CONVERTED", False),
        (["one report failed"], None, False),
    ],
)
def test_tc_val_strict_024_response_complete(errors: list[str], code: str | None, complete: bool) -> None:
    issue = ConversionIssue(source="manual", message="m", code=code, severity=ConversionIssueSeverity.WARNING)
    response = ConversionResponse(errors=errors, issues=[issue], total_processed=1, successful=1, failed=0)
    assert response.model_dump()["complete"] is complete
