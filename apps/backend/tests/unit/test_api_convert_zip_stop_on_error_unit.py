"""API unit tests for convert-zip branches and remaining stop_on_error paths."""

from __future__ import annotations

import builtins
import io
import zipfile
from typing import Any

import pytest
from fastapi.testclient import TestClient
from src import api as api_module
from src.schemas.validation import AggregatedValidationResult, ValidationLayer, ValidationResult
from src.utilities.conversion import ConversionError
from src.utilities.security import verify_supabase_token


class _FakeStatsService:
    async def log_translation(self, **_kwargs: Any) -> str:
        return "test-translation-id"


class _FakeWebhookService:
    async def notify_translation_failed(self, **_kwargs: Any) -> None:
        return None

    async def notify_translation_success(self, **_kwargs: Any) -> None:
        return None

    async def notify_translation_completed(self, **_kwargs: Any) -> None:
        return None

    async def notify_bulk_completed(self, **_kwargs: Any) -> None:
        return None


class _ValidationPassService:
    def validate_all_layers(self, _tac: str) -> AggregatedValidationResult:
        return AggregatedValidationResult.from_results(
            [ValidationResult(passed=True, layer=ValidationLayer.AIRPORT_ICAO)]
        )


def _read_zip_payload(content: bytes) -> dict[str, str]:
    with zipfile.ZipFile(io.BytesIO(content), "r") as zf:
        return {name: zf.read(name).decode("utf-8") for name in zf.namelist()}


@pytest.fixture
def client(monkeypatch):
    async def override_verify_token():
        return {"sub": "test-user", "aud": "test-aud"}

    def fake_convert(tac: str, iwxxm_version: str = "2025-2", **_kwargs: Any):
        xml = f'<iwxxm:METAR version="{iwxxm_version}">{tac[:16]}</iwxxm:METAR>'
        return xml, None

    monkeypatch.setattr(api_module, "ValidationService", _ValidationPassService)
    monkeypatch.setattr(api_module, "convert_metar_tac_with_metadata", fake_convert)
    monkeypatch.setattr(api_module, "statistics_service", _FakeStatsService())
    monkeypatch.setattr(api_module, "webhook_service", _FakeWebhookService())

    api_module.app.dependency_overrides[verify_supabase_token] = override_verify_token
    test_client = TestClient(api_module.app)
    yield test_client
    api_module.app.dependency_overrides.clear()


def test_convert_stop_on_error_true_manual_breaks_on_conversion_error(client, monkeypatch):
    def always_fail_convert(*_args: Any, **_kwargs: Any):
        raise ConversionError("forced conversion failure")

    monkeypatch.setattr(api_module, "convert_metar_tac_with_metadata", always_fail_convert)

    response = client.post(
        "/api/v1/convert",
        data={
            "manual_text": (
                "METAR KJFK 010000Z 00000KT CAVOK 10/08 Q1013\nMETAR KLAX 010000Z 00000KT CAVOK 10/08 Q1013"
            ),
            "stop_on_error": "true",
        },
    )

    assert response.status_code == 400
    detail = response.json()["detail"]
    assert detail["total_errors"] == 1
    assert detail["issues"][0]["code"] == "CONVERSION_ERROR"


def test_convert_stop_on_error_true_files_break_on_conversion_error(client, monkeypatch):
    async def fake_read_uploaded_text(_upload_file):
        return "METAR KJFK 010000Z 00000KT CAVOK 10/08 Q1013", None

    def always_fail_convert(*_args: Any, **_kwargs: Any):
        raise ConversionError("forced conversion failure")

    monkeypatch.setattr(api_module, "read_uploaded_text", fake_read_uploaded_text)
    monkeypatch.setattr(api_module, "convert_metar_tac_with_metadata", always_fail_convert)

    response = client.post(
        "/api/v1/convert",
        data={"stop_on_error": "true"},
        files=[
            ("files", ("one.txt", "ignored", "text/plain")),
            ("files", ("two.txt", "ignored", "text/plain")),
        ],
    )

    assert response.status_code == 400
    detail = response.json()["detail"]
    assert detail["total_errors"] == 1


def test_convert_stop_on_error_false_files_continue_after_conversion_error(client, monkeypatch):
    async def fake_read_uploaded_text(_upload_file):
        return "METAR KJFK 010000Z 00000KT CAVOK 10/08 Q1013", None

    call_count = {"value": 0}

    def fail_then_succeed_convert(_tac: str, iwxxm_version: str = "2025-2", **_kwargs: Any):
        call_count["value"] += 1
        if call_count["value"] == 1:
            raise ConversionError("forced conversion failure")
        return f'<iwxxm:METAR version="{iwxxm_version}">ok</iwxxm:METAR>', None

    monkeypatch.setattr(api_module, "read_uploaded_text", fake_read_uploaded_text)
    monkeypatch.setattr(api_module, "convert_metar_tac_with_metadata", fail_then_succeed_convert)

    response = client.post(
        "/api/v1/convert",
        data={"stop_on_error": "false"},
        files=[
            ("files", ("one.txt", "ignored", "text/plain")),
            ("files", ("two.txt", "ignored", "text/plain")),
        ],
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["total_processed"] == 2
    assert payload["successful"] == 1
    assert payload["failed"] == 1
    assert any(issue["code"] == "CONVERSION_ERROR" for issue in payload["issues"])
