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
    return client.post("/api/v1/convert", files={k: (None, v) for k, v in fields.items()})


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
        {
            "manual_text": tac,
            "product": "TAF",
            "conversion_library_id": "LIB.CONVERSION.ICAO_2025",
            "lint": "false",
            "bulletin_date": "2026-09-30",
        },
    )
    assert response.status_code == 200, response.text[:800]
    body = response.json()
    results = body.get("results") or []
    assert len(results) == 1
    xml = results[0].get("content") or results[0].get("xml") or results[0].get("iwxxm_xml") or ""
    issues = body.get("issues") or results[0].get("issues") or []
    messages = [str(issue.get("message", "")) for issue in issues if isinstance(issue, dict)]
    header_fail = any("unable to parse TAF header" in msg for msg in messages)
    if expect_success:
        assert body.get("successful", 0) >= 1 or body.get("ok") is True
        assert "iwxxm" in xml.lower()
        assert "mzbz" in xml.lower()
        assert not header_fail
    else:
        assert header_fail or body.get("failed", 0) >= 1 or body.get("ok") is False


def test_api_split_joins_belize_continuation_before_convert(convert_client: TestClient) -> None:
    from src import api as api_module

    joined = api_module.split_manual_entries(_BELIZE_MULTI, product="TAF")
    assert joined == [_BELIZE_SINGLE]


def test_api_convert_mutation_verbs_for_multiline_taf(convert_client: TestClient) -> None:
    """Create / update / delete-equivalent surfaces for the evolve-auto matrix."""
    create = _multipart_post(
        convert_client,
        {
            "manual_text": _BELIZE_MULTI,
            "product": "TAF",
            "conversion_library_id": "LIB.CONVERSION.ICAO_2025",
            "lint": "false",
            "bulletin_date": "2026-09-30",
        },
    )
    assert create.status_code == 200
    assert (create.json().get("successful") or 0) >= 1

    edited = _BELIZE_MULTI.replace("SCT023", "SCT024")
    update = _multipart_post(
        convert_client,
        {
            "manual_text": edited,
            "product": "TAF",
            "conversion_library_id": "LIB.CONVERSION.ICAO_2025",
            "lint": "false",
            "bulletin_date": "2026-09-30",
        },
    )
    assert update.status_code == 200
    assert (update.json().get("successful") or 0) >= 1

    deleted = _multipart_post(
        convert_client,
        {
            "manual_text": "",
            "product": "TAF",
            "conversion_library_id": "LIB.CONVERSION.ICAO_2025",
            "lint": "false",
        },
    )
    assert deleted.status_code in {400, 422}
