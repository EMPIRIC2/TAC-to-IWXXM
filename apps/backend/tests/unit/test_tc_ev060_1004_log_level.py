"""TC-EV060-1004 / UJ-063: logs do not hold tokens (#1004).

Spec: docs/test-plan.md TC-EV060-1004-001..002; [Corpus: product §F29]
[Corpus: api] [Corpus: tests].
"""

from __future__ import annotations

import logging

import pytest
from fastapi.testclient import TestClient
from src import api as api_module
from src.utilities.observability import (
    SecretRedactFilter,
)
from src.utilities.security import verify_supabase_token

TAC_SAMPLE = "METAR KJFK 121151Z 18008KT 10SM FEW250 22/14 A3012="
FAKE_JWT = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.e30.secret-token-value"


@pytest.fixture
def client() -> TestClient:
    async def override_verify_token():
        return {"sub": "test-user", "aud": "test-aud"}

    api_module.app.dependency_overrides[verify_supabase_token] = override_verify_token
    test_client = TestClient(api_module.app)
    yield test_client
    api_module.app.dependency_overrides.clear()


def _convert(client: TestClient, headers: dict[str, str] | None = None):
    return client.post(
        "/api/v1/convert",
        json={"tac": TAC_SAMPLE, "product": "METAR"},
        headers=headers or {},
    )


def test_tc_ev060_1004_002_debug_does_not_dump_secrets(client: TestClient, caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level(logging.DEBUG):
        response = _convert(
            client,
            headers={"Authorization": f"Bearer {FAKE_JWT}"},
        )
    assert response.status_code == 200, response.text[:400]
    blob = caplog.text
    assert FAKE_JWT not in blob
    assert "secret-token-value" not in blob
    assert "Bearer eyJ" not in blob


def test_tc_ev060_1004_secret_redact_filter_strips_jwt() -> None:
    filt = SecretRedactFilter()
    record = logging.LogRecord(
        name="src.api",
        level=logging.DEBUG,
        pathname=__file__,
        lineno=1,
        msg=f"Authorization: Bearer {FAKE_JWT}",
        args=(),
        exc_info=None,
    )
    assert filt.filter(record) is True
    assert FAKE_JWT not in str(record.msg)
    assert "[REDACTED" in str(record.msg)


def test_tc_ev060_1004_secret_redact_filter_leaves_plain_messages() -> None:
    filt = SecretRedactFilter()
    record = logging.LogRecord(
        name="src.api",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="plain convert message",
        args=(),
        exc_info=None,
    )
    assert filt.filter(record) is True
    assert record.msg == "plain convert message"


def test_tc_ev060_1004_secret_redact_filter_tolerates_getmessage_errors() -> None:
    filt = SecretRedactFilter()
    record = logging.LogRecord(
        name="src.api",
        level=logging.DEBUG,
        pathname=__file__,
        lineno=1,
        msg="ok",
        args=(),
        exc_info=None,
    )

    def _boom() -> str:
        raise RuntimeError("boom")

    record.getMessage = _boom  # type: ignore[method-assign]
    assert filt.filter(record) is True
