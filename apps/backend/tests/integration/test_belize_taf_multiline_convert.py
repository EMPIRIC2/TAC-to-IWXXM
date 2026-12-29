"""API convert: Belize multiline TAF continuation lines stay one forecast.

Provenance: caribbean harvest id 0003 / MANUAL_INPUT_2_2 TAFMZBZ1_20260930120906.
[Corpus: product §F6] [Corpus: product §F20] [Corpus: api] [Corpus: tests]
"""

from __future__ import annotations

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from src.api import app
from src.utilities.security import verify_supabase_token

pytestmark = [pytest.mark.integration]

_BELIZE_MULTI = (
    "TAF MZBZ 301500Z 3018/0118 11007KT 9999 SCT023\n"
    "PROB30 TEMPO 3018/3021 TS FEW012CB\n"
    "PROB30 TEMPO 0106/0115 5000 SHRA BKN015="
)
_BELIZE_SINGLE = (
    "TAF MZBZ 301500Z 3018/0118 11007KT 9999 SCT023 "
    "PROB30 TEMPO 3018/3021 TS FEW012CB "
    "PROB30 TEMPO 0106/0115 5000 SHRA BKN015="
)
_TRUNCATED = "TAF MZBZ 301500Z 11007KT 9999 SCT023"


@pytest.fixture
def convert_client() -> Iterator[TestClient]:
    async def _auth_user() -> dict[str, str]:
        return {"sub": "belize-taf-multiline-user", "aud": "test"}

    app.dependency_overrides[verify_supabase_token] = _auth_user
    client = TestClient(app)
    yield client
    app.dependency_overrides.clear()


def _multipart_post(client: TestClient, fields: dict[str, str]):
    return client.post("/api/v1/convert", json=fields)


@pytest.mark.parametrize(
    ("tac", "expect_success"),
    [
        (_BELIZE_MULTI, True),
        (_BELIZE_SINGLE, True),
        (_TRUNCATED, False),
    ],
    ids=["multiline", "single-line", "truncated"],
)
def test_api_convert_belize_taf_continuation_matrix(
    convert_client: TestClient,
    tac: str,
    expect_success: bool,
) -> None:
    response = _multipart_post(
        convert_client,
        {"tac": tac, "product": "TAF", "date": "2026-09-30"},
    )
    assert response.status_code == 200, response.text[:800]
    body = response.json()
    results = body["reports"]
    assert len(results) == 1
    xml = results[0]["iwxxm"] or ""
    messages = [issue["message"] for issue in results[0]["issues"]]
    header_fail = any("unable to parse TAF header" in msg for msg in messages)
    if expect_success:
        assert body["ok"] is True
        assert "iwxxm" in xml.lower()
        assert "mzbz" in xml.lower()
        assert not header_fail
    else:
        assert body["ok"] is False


def test_api_convert_mutation_verbs_for_multiline_taf(convert_client: TestClient) -> None:
    """Create / update / delete-equivalent surfaces for the evolve-auto matrix."""
    create = _multipart_post(
        convert_client,
        {"tac": _BELIZE_MULTI, "product": "TAF", "date": "2026-09-30"},
    )
    assert create.status_code == 200
    assert create.json()["ok"] is True

    edited = _BELIZE_MULTI.replace("SCT023", "SCT024")
    update = _multipart_post(
        convert_client,
        {"tac": edited, "product": "TAF", "date": "2026-09-30"},
    )
    assert update.status_code == 200
    assert update.json()["ok"] is True

    deleted = _multipart_post(
        convert_client,
        {"tac": "", "product": "TAF"},
    )
    assert deleted.status_code == 422
