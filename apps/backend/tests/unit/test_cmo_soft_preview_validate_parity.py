"""CMO soft-preview vs validate parity — AIRPORT_ICAO false fails (T002).

[Corpus: product §F2/F13] [Corpus: api]
XML-only POST /api/v1/validate must not fail AIRPORT_ICAO when no TAC is sent.
is_valid must AND package XSD/Schematron success.
"""

from __future__ import annotations

from typing import Any, ClassVar
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from iwxxm_validate import ValidationReport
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
    )


def _fake_sdk_fail(*_args: object, **_kwargs: object) -> ValidationReport:
    return ValidationReport(
        ok=False,
        iwxxm_version="2025-2",
        profile="ICAO_2025",
        issues=[],
    )


def test_xml_only_validate_all_skips_airport_icao(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    """V+: XML-only ALL layers must not put AIRPORT_ICAO in layers_failed (TTPP / T002)."""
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

    captured: dict[str, Any] = {}

    def fake_complete(**kwargs: Any) -> _FakeResult:
        captured.update(kwargs)
        # Route must have already filtered TAC layers when tac empty.
        layers = kwargs.get("layers") or []
        assert ValidationLayer.AIRPORT_ICAO not in layers
        assert ValidationLayer.TAC_SYNTAX not in layers
        return _FakeResult()

    orch = MagicMock()
    orch.validate_complete.side_effect = fake_complete
    monkeypatch.setattr(api_module, "get_validation_orchestrator", lambda: orch)

    xml = (
        '<?xml version="1.0"?>'
        '<iwxxm:METAR xmlns:iwxxm="http://icao.int/iwxxm/2025-2">'
        "<iwxxm:aerodrome><gml:identifier>TTPP</gml:identifier></iwxxm:aerodrome>"
        "</iwxxm:METAR>"
    )
    response = client.post(
        "/api/v1/validate",
        files={
            "xml_content": (None, xml),
            "iwxxm_version": (None, "2025-2"),
            "product": (None, "TAF"),
            "layers": (None, "ALL"),
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["is_valid"] is True
    assert body["package_ok"] is True
    failed = body.get("layers_failed") or []
    assert "AIRPORT_ICAO" not in failed
    assert "airport_icao" not in [str(x).lower() for x in failed]
    assert captured.get("tac_text", "MISSING") in ("", None) or not str(captured.get("tac_text")).strip()


def test_xml_only_validate_is_valid_false_when_package_fails(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    """V-: package XSD/SCH failure must flip is_valid even if orchestrator layers pass."""
    monkeypatch.setattr(api_module, "iwxxm_validate_fn", _fake_sdk_fail)

    class _FakeResult:
        is_valid = True
        version = "2025-2"
        layers_run: ClassVar[list[Any]] = []
        layers_passed: ClassVar[list[Any]] = []
        layers_failed: ClassVar[list[Any]] = []
        all_issues: ClassVar[list[Any]] = []
        issues_by_layer: ClassVar[dict[Any, list[Any]]] = {}
        stopped_at_layer = None

    orch = MagicMock()
    orch.validate_complete.return_value = _FakeResult()
    monkeypatch.setattr(api_module, "get_validation_orchestrator", lambda: orch)

    response = client.post(
        "/api/v1/validate",
        files={
            "xml_content": (None, "<root/>"),
            "iwxxm_version": (None, "2025-2"),
            "layers": (None, "ALL"),
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["package_ok"] is False
    assert body["is_valid"] is False


@pytest.mark.parametrize(
    ("product", "expect_icao", "expect_syntax"),
    [
        ("METAR", True, True),
        ("TAF", True, False),
        ("SIGMET", False, False),
    ],
)
def test_tac_present_validate_filters_layers_by_product(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
    product: str,
    expect_icao: bool,
    expect_syntax: bool,
) -> None:
    """When TAC is present, TAC layers follow convert product gates."""
    monkeypatch.setattr(api_module, "iwxxm_validate_fn", _fake_sdk_ok)
    captured: dict[str, Any] = {}

    class _FakeResult:
        is_valid = True
        version = "2025-2"
        layers_run: ClassVar[list[Any]] = []
        layers_passed: ClassVar[list[Any]] = []
        layers_failed: ClassVar[list[Any]] = []
        all_issues: ClassVar[list[Any]] = []
        issues_by_layer: ClassVar[dict[Any, list[Any]]] = {}
        stopped_at_layer = None

    def fake_complete(**kwargs: Any) -> _FakeResult:
        captured.update(kwargs)
        return _FakeResult()

    orch = MagicMock()
    orch.validate_complete.side_effect = fake_complete
    monkeypatch.setattr(api_module, "get_validation_orchestrator", lambda: orch)

    tac = "METAR TTPP 010000Z 00000KT CAVOK="
    if product == "TAF":
        tac = "TAF TTPP 010000Z 0100/0206 00000KT CAVOK="
    response = client.post(
        "/api/v1/validate",
        files={
            "manual_text": (None, tac),
            "xml_content": (None, "<root/>"),
            "iwxxm_version": (None, "2025-2"),
            "product": (None, product),
            "layers": (None, "ALL"),
        },
    )
    assert response.status_code == 200, response.text
    layers = captured.get("layers") or []
    assert (ValidationLayer.AIRPORT_ICAO in layers) is expect_icao
    assert (ValidationLayer.TAC_SYNTAX in layers) is expect_syntax
