"""TC-VAL-STRICT-012: a check that rejected the file is listed as failed, not passed.

``POST /api/v1/validate`` answered ``is_valid: false`` for a file XSD or
Schematron rejected, yet still listed XML_SCHEMA and SCHEMATRON under
``layers_passed``. The page then showed a tick on the failed step.

Spec: docs/test-plan.csv TC-VAL-STRICT-012.
[Corpus: product §F2] [Corpus: api §validate] [Corpus: tests]
"""

from __future__ import annotations

import os
import re
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from iwxxm_validate import rust_available
from src import api as api_module
from src.routers.comprehensive_validation import _package_level_ok

from tac2iwxxm import convert

METAR = "METAR KJFK 211451Z 18005KT 10SM FEW050 22/12 A2992="


def _validate(xml: str) -> dict[str, object]:
    response = TestClient(api_module.app).post(
        "/api/v1/validate",
        data={"xml_content": xml, "product": "METAR", "stop_on_error": "false", "layers": "ALL"},
    )
    assert response.status_code == 200, response.text
    return response.json()


@pytest.fixture(scope="module")
def metar_xml() -> str:
    xml = convert(METAR, product="metar").xml
    assert xml
    return xml


def _require_rust() -> None:
    if not rust_available():
        assert not os.environ.get("CI"), "Rust validator missing in CI: Schematron would be skipped"
        pytest.skip("iwxxm_validate._rust not built (make build-iwxxm-validate-native)")


def test_tc_val_strict_012_xsd_fault_lists_xml_schema_as_failed(metar_xml: str) -> None:
    bad, count = re.subn(r"(<iwxxm:airTemperature[^>]*>)[^<]*<", r"\1notanumber<", metar_xml, count=1)
    assert count == 1
    body = _validate(bad)
    assert body["is_valid"] is False
    assert "XML_SCHEMA" in body["layers_failed"]
    assert "XML_SCHEMA" not in body["layers_passed"]


def test_tc_val_strict_012_schematron_fault_lists_schematron_as_failed(metar_xml: str) -> None:
    _require_rust()
    bad, count = re.subn(r'(<iwxxm:airTemperature[^>]*uom=")Cel"', r'\1K"', metar_xml, count=1)
    assert count == 1
    body = _validate(bad)
    assert body["is_valid"] is False
    assert "SCHEMATRON" in body["layers_failed"]
    assert "SCHEMATRON" not in body["layers_passed"]
    # XSD still passed: only the check that rejected the file moves.
    assert "XML_SCHEMA" in body["layers_passed"]


def test_tc_val_strict_012_good_file_lists_both_as_passed(metar_xml: str) -> None:
    _require_rust()
    body = _validate(metar_xml)
    assert body["is_valid"] is True
    assert {"XML_SCHEMA", "SCHEMATRON"} <= set(body["layers_passed"])
    assert body["layers_failed"] == []


def _issue(severity: str, layer: str) -> SimpleNamespace:
    return SimpleNamespace(severity=severity, layer=layer)


@pytest.mark.parametrize(
    ("report", "level", "expected"),
    [
        (SimpleNamespace(stages=[], issues=[]), "xsd", True),
        (SimpleNamespace(stages=None, issues=None), "xsd", True),
        (SimpleNamespace(stages=[], issues=[_issue("error", "xsd")]), "xsd", False),
        (SimpleNamespace(stages=[], issues=[_issue("error", "xsd")]), "schematron", True),
        (SimpleNamespace(stages=[], issues=[_issue("warning", "schematron")]), "schematron", True),
        (SimpleNamespace(stages=[], issues=[_issue("error", "Schematron")]), "schematron", False),
        (SimpleNamespace(stages=[SimpleNamespace(stage="XSD", ok=False)], issues=[]), "xsd", False),
        (SimpleNamespace(stages=[SimpleNamespace(stage="xsd", ok=True)], issues=[]), "xsd", True),
        (SimpleNamespace(stages=[SimpleNamespace(stage="xsd", ok=False)], issues=[]), "schematron", True),
    ],
)
def test_tc_val_strict_012_package_level_ok(report: SimpleNamespace, level: str, expected: bool) -> None:
    assert _package_level_ok(report, level) is expected
