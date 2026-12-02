"""API-01 / API-02 — Guyana closeout validate product routing + layers_run.

[Corpus: api] [Corpus: product §F2/F11/F13]
"""

from __future__ import annotations

from typing import Any, ClassVar
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from iwxxm_validate import ValidationReport
from iwxxm_validate.models.report import StageResult
from src import api as api_module
from src.schemas.validation import ValidationLayer
from src.utilities.security import verify_supabase_token


@pytest.fixture
def client() -> Any:
    async def override_verify_token() -> dict[str, str]:
        return {"sub": "test-user", "aud": "test-aud"}

    api_module.app.dependency_overrides[verify_supabase_token] = override_verify_token
    test_client = TestClient(api_module.app)
    yield test_client
    api_module.app.dependency_overrides.clear()


def _fake_sdk_ok(*_args: object, **_kwargs: object) -> ValidationReport:
    return ValidationReport(
        ok=True,
        iwxxm_version="2025-2",
        profile="ICAO_2025",
        issues=[],
        stages=[],
    )


@pytest.mark.parametrize(
    ("product", "tac", "xml_root"),
    [
        (
            "TAF",
            "TAF SYCJ 261700Z 2718/2818 05006KT 9999 BKN022=",
            "TAF",
        ),
        (
            "SIGMET",
            (
                "SYGC SIGMET A1 VALID 251324/251724 SYCJ -\n"
                "SYGC GEORGETOWN FIR ISOL EMBD TS OBS AT 1320Z "
                "WI N0704 W05828 - N0647 W05802 - N0704 W05828 TOP FL400 MOV W NC="
            ),
            "SIGMET",
        ),
    ],
    ids=["taf", "sigmet"],
)
def test_validate_convert_first_passes_product(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
    product: str,
    tac: str,
    xml_root: str,
) -> None:
    """API-01: convert-first /validate must forward product= (not METAR-only parse)."""
    captured: dict[str, Any] = {}

    def fake_convert(manual_text: str, **kwargs: Any) -> tuple[str, None]:
        captured["manual_text"] = manual_text
        captured.update(kwargs)
        return f"<iwxxm:{xml_root}/>", None

    class _FakeResult:
        is_valid = True
        version = "2025-2"
        layers_run: ClassVar[list[Any]] = [ValidationLayer.XML_WELLFORMED]
        layers_passed: ClassVar[list[Any]] = [ValidationLayer.XML_WELLFORMED]
        layers_failed: ClassVar[list[Any]] = []
        all_issues: ClassVar[list[Any]] = []
        issues_by_layer: ClassVar[dict[Any, list[Any]]] = {}
        stopped_at_layer = None

    orch = MagicMock()
    orch.validate_complete.return_value = _FakeResult()
    monkeypatch.setattr(api_module, "convert_metar_tac_with_metadata", fake_convert)
    monkeypatch.setattr(api_module, "iwxxm_validate_fn", _fake_sdk_ok)
    monkeypatch.setattr(api_module, "get_validation_orchestrator", lambda: orch)

    response = client.post(
        "/api/v1/validate",
        files={
            "manual_text": (None, tac),
            "iwxxm_version": (None, "2025-2"),
            "product": (None, product),
            "layers": (None, "XML_WELLFORMED"),
        },
    )
    assert response.status_code == 200, response.text
    assert captured.get("product") == product
    assert "PARSE_ERROR" not in response.text
    assert "no METAR" not in response.text.lower()


def test_validate_layers_run_includes_package_xsd_and_schematron(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """API-02: requested XML_SCHEMA/SCHEMATRON appear in layers_run after package skip."""
    monkeypatch.setattr(api_module, "iwxxm_validate_fn", _fake_sdk_ok)

    class _FakeResult:
        is_valid = True
        version = "2025-2"
        # Orchestrator skips XSD/SCH when package SDK already ran them.
        layers_run: ClassVar[list[Any]] = [ValidationLayer.XML_WELLFORMED]
        layers_passed: ClassVar[list[Any]] = [ValidationLayer.XML_WELLFORMED]
        layers_failed: ClassVar[list[Any]] = []
        all_issues: ClassVar[list[Any]] = []
        issues_by_layer: ClassVar[dict[Any, list[Any]]] = {}
        stopped_at_layer = None

    orch = MagicMock()
    orch.validate_complete.return_value = _FakeResult()
    monkeypatch.setattr(api_module, "get_validation_orchestrator", lambda: orch)

    response = client.post(
        "/api/v1/validate",
        data={
            "xml_content": "<iwxxm:METAR/>",
            "iwxxm_version": "2025-2",
            "layers": ["XML_WELLFORMED", "XML_SCHEMA", "SCHEMATRON"],
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    layers_run = body.get("layers_run") or []
    assert "XML_SCHEMA" in layers_run
    assert "SCHEMATRON" in layers_run


def test_validate_layers_merge_skips_duplicate_orch_layer(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """API-02: package merge does not re-append layers already on the orch lists."""
    monkeypatch.setattr(api_module, "iwxxm_validate_fn", _fake_sdk_ok)

    class _FakeResult:
        is_valid = True
        version = "2025-2"
        layers_run: ClassVar[list[Any]] = [
            ValidationLayer.XML_WELLFORMED,
            ValidationLayer.XML_SCHEMA,
            ValidationLayer.SCHEMATRON,
        ]
        layers_passed: ClassVar[list[Any]] = [
            ValidationLayer.XML_WELLFORMED,
            ValidationLayer.XML_SCHEMA,
            ValidationLayer.SCHEMATRON,
        ]
        layers_failed: ClassVar[list[Any]] = []
        all_issues: ClassVar[list[Any]] = []
        issues_by_layer: ClassVar[dict[Any, list[Any]]] = {}
        stopped_at_layer = None

    orch = MagicMock()
    orch.validate_complete.return_value = _FakeResult()
    monkeypatch.setattr(api_module, "get_validation_orchestrator", lambda: orch)

    response = client.post(
        "/api/v1/validate",
        data={
            "xml_content": "<iwxxm:METAR/>",
            "iwxxm_version": "2025-2",
            "layers": ["XML_WELLFORMED", "XML_SCHEMA", "SCHEMATRON"],
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body.get("layers_run") == ["XML_WELLFORMED", "XML_SCHEMA", "SCHEMATRON"]
    assert body.get("layers_passed") == ["XML_WELLFORMED", "XML_SCHEMA", "SCHEMATRON"]


def test_validate_layers_run_omits_unrequested_package_layers(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """API-02 mutation: unrequested XSD/SCH must not appear in layers_run."""
    monkeypatch.setattr(api_module, "iwxxm_validate_fn", _fake_sdk_ok)

    class _FakeResult:
        is_valid = True
        version = "2025-2"
        layers_run: ClassVar[list[Any]] = [ValidationLayer.XML_WELLFORMED]
        layers_passed: ClassVar[list[Any]] = [ValidationLayer.XML_WELLFORMED]
        layers_failed: ClassVar[list[Any]] = []
        all_issues: ClassVar[list[Any]] = []
        issues_by_layer: ClassVar[dict[Any, list[Any]]] = {}
        stopped_at_layer = None

    orch = MagicMock()
    orch.validate_complete.return_value = _FakeResult()
    monkeypatch.setattr(api_module, "get_validation_orchestrator", lambda: orch)

    response = client.post(
        "/api/v1/validate",
        data={
            "xml_content": "<iwxxm:METAR/>",
            "iwxxm_version": "2025-2",
            "layers": ["XML_WELLFORMED"],
        },
    )
    assert response.status_code == 200, response.text
    layers_run = response.json().get("layers_run") or []
    assert "XML_SCHEMA" not in layers_run
    assert "SCHEMATRON" not in layers_run


def test_validate_layers_failed_includes_package_xsd_stage(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """API-02 failure: package xsd stage ok=False lands in layers_failed."""

    def fake_sdk_xsd_fail(*_args: object, **_kwargs: object) -> ValidationReport:
        return ValidationReport(
            ok=False,
            iwxxm_version="2025-2",
            profile="ICAO_2025",
            issues=[],
            stages=[
                StageResult(stage="xsd", label="XSD", ok=False, issues=[]),
                StageResult(stage="schematron", label="Schematron", ok=True, issues=[]),
            ],
        )

    monkeypatch.setattr(api_module, "iwxxm_validate_fn", fake_sdk_xsd_fail)

    class _FakeResult:
        is_valid = True
        version = "2025-2"
        layers_run: ClassVar[list[Any]] = [ValidationLayer.XML_WELLFORMED]
        layers_passed: ClassVar[list[Any]] = [ValidationLayer.XML_WELLFORMED]
        layers_failed: ClassVar[list[Any]] = []
        all_issues: ClassVar[list[Any]] = []
        issues_by_layer: ClassVar[dict[Any, list[Any]]] = {}
        stopped_at_layer = None

    orch = MagicMock()
    orch.validate_complete.return_value = _FakeResult()
    monkeypatch.setattr(api_module, "get_validation_orchestrator", lambda: orch)

    response = client.post(
        "/api/v1/validate",
        data={
            "xml_content": "<iwxxm:METAR/>",
            "iwxxm_version": "2025-2",
            "layers": ["XML_WELLFORMED", "XML_SCHEMA", "SCHEMATRON"],
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert "XML_SCHEMA" in (body.get("layers_failed") or [])
    assert "SCHEMATRON" in (body.get("layers_passed") or [])
    assert body.get("is_valid") is False
