"""TC-VAL-STRICT-007..008: the API runs strict XSD and Schematron, and /health reports the validator.

The API used to list XSD and Schematron as passed while both were skipped
on the server. These tests feed converted reports with one planted fault
through the same adapter the routes use and require the exact error.

Spec: docs/test-plan.csv TC-VAL-STRICT-007..008.
[Corpus: product §F2] [Corpus: product §F13] [Corpus: api §Health] [Corpus: env] [Corpus: tests]
"""

from __future__ import annotations

import os
import re

import pytest
from fastapi.testclient import TestClient
from iwxxm_validate import rust_available
from src import api as api_module
from src.routers import health
from src.services.iwxxm_validation_adapter import validate_schematron, validate_xml_schema

from tac2iwxxm import convert

SKIP_CODES = {"SCHEMA_IMPORT_WARNING", "SCHEMATRON_SKIPPED", "XSD_SKIPPED"}
REPORTS = {
    "metar": "METAR KJFK 211451Z 18005KT 10SM FEW050 22/12 A2992=",
    "taf": "TAF KJFK 211130Z 2112/2218 18005KT P6SM FEW050=",
}


def _xml(product: str) -> str:
    result = convert(REPORTS[product], product=product)
    assert result.xml
    return result.xml


def _codes(result: object) -> set[str]:
    return {str(getattr(issue, "code", "")) for issue in getattr(result, "issues", [])}


@pytest.mark.parametrize("product", sorted(REPORTS))
def test_tc_val_strict_007_converted_report_passes_xsd_without_skip(product: str) -> None:
    """A converted report passes XSD, and no "skipped" code is reported."""
    result = validate_xml_schema(_xml(product), "2025-2")
    assert result.is_valid is True
    assert _codes(result) & SKIP_CODES == set()


def test_tc_val_strict_007_xsd_rejects_planted_fault() -> None:
    """Text in a number field is an XSD error, not a pass."""
    bad, count = re.subn(r"(<iwxxm:airTemperature[^>]*>)[^<]*<", r"\1notanumber<", _xml("metar"), count=1)
    assert count == 1
    result = validate_xml_schema(bad, "2025-2")
    assert result.is_valid is False
    assert any("'notanumber' is not a valid value" in issue.message for issue in result.issues)


def test_tc_val_strict_007_schematron_runs_and_rejects_planted_fault() -> None:
    """Schematron runs (no skip) and names the broken rule. CI must have the Rust validator."""
    if not rust_available():
        assert not os.environ.get("CI"), "Rust validator missing in CI: Schematron would be skipped"
        pytest.skip("iwxxm_validate._rust not built (make build-iwxxm-validate-native)")
    good = validate_schematron(_xml("metar"), "2025-2")
    assert good.is_valid is True
    assert _codes(good) & SKIP_CODES == set()

    bad, count = re.subn(r'(<iwxxm:airTemperature[^>]*uom=")Cel"', r'\1K"', _xml("metar"), count=1)
    assert count == 1
    result = validate_schematron(bad, "2025-2")
    assert result.is_valid is False
    assert any("MeteorologicalAerodromeObservation-3" in issue.message for issue in result.issues)


@pytest.mark.parametrize(
    ("saxon", "rust", "required", "status_code", "status", "available"),
    [
        (True, True, "1", 200, "healthy", True),
        (True, False, "1", 200, "healthy", True),
        (False, True, "", 200, "degraded", True),
        (False, True, "1", 503, "degraded", True),
        (False, False, "", 200, "degraded", False),
        (False, False, "1", 503, "degraded", False),
    ],
)
def test_tc_val_strict_008_health_reports_the_validator(
    monkeypatch: pytest.MonkeyPatch,
    saxon: bool,
    rust: bool,
    required: str,
    status_code: int,
    status: str,
    available: bool,
) -> None:
    """/health is healthy only with the full engine, and answers 503 when it is required and missing."""
    monkeypatch.setattr(health, "saxon_ready", lambda: saxon)
    monkeypatch.setattr(health, "rust_available", lambda: rust)
    monkeypatch.setenv("REQUIRE_NATIVE_VALIDATOR", required)
    response = TestClient(api_module.app).get("/health")
    assert response.status_code == status_code
    body = response.json()
    assert body["schematron_available"] is available
    assert body["status"] == status
    assert body["tac2iwxxm_available"] is True


def test_tc_val_strict_008_health_compiles_the_rules_before_the_first_request(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """/health reports the real engine: Saxon installed and the 2025-2 rules compiled."""
    from iwxxm_validate import schematron_saxon

    monkeypatch.setenv("REQUIRE_NATIVE_VALIDATOR", "1")
    response = TestClient(api_module.app).get("/health")
    assert response.status_code == 200
    assert response.json()["schematron_available"] is True
    assert schematron_saxon._compile_rules.cache_info().currsize >= 1
