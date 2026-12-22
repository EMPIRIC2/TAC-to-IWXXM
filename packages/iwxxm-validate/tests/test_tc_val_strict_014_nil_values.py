"""TC-VAL-STRICT-014: Schematron accepts values that are correctly nil.

The rules say "if the element exists and is not nil, its unit must be X". The
Rust engine could not read ``@xsi:nil``, so a report with a missing
temperature or pressure was rejected for its unit. A real unit fault must
still be rejected.

Spec: docs/test-plan.csv TC-VAL-STRICT-014.
[Corpus: product §F2] [Corpus: product §F13] [Corpus: tests]
"""

from __future__ import annotations

import importlib
import re
from pathlib import Path

import pytest
from iwxxm_validate import rust_available, validate_iwxxm

METAR = (
    Path(__file__).resolve().parents[3]
    / "vendor"
    / "schemas"
    / "iwxxm"
    / "2025-2"
    / "IWXXM"
    / "examples"
    / "metar-A3-1.xml"
)
NIL = 'xsi:nil="true" nilReason="http://codes.wmo.int/common/nil/missing" uom="N/A"'
FIELDS = {
    "airTemperature": "METAR_SPECI.MeteorologicalAerodromeObservation-3",
    "dewpointTemperature": "METAR_SPECI.MeteorologicalAerodromeObservation-4",
    "qnh": "METAR_SPECI.MeteorologicalAerodromeObservation-5",
}


@pytest.fixture(scope="module")
def metar_xml() -> str:
    return METAR.read_text(encoding="utf-8")


@pytest.fixture(autouse=True, params=["saxon", "rust"])
def engine(request: pytest.FixtureRequest, monkeypatch: pytest.MonkeyPatch) -> str:
    """Run each case on Saxon and on the Rust fallback (Saxon switched off)."""
    if request.param == "rust":
        monkeypatch.setattr(importlib.import_module("iwxxm_validate.validate_iwxxm"), "saxon_available", lambda: False)
    return str(request.param)


def _errors(xml: str) -> list[str]:
    if not rust_available():
        pytest.skip("iwxxm_validate._rust not built (make build-iwxxm-validate-native)")
    report = validate_iwxxm(xml, iwxxm_version="2025-2")
    return [issue.message for issue in report.issues if issue.severity == "error"]


@pytest.mark.parametrize("field", sorted(FIELDS))
def test_tc_val_strict_014_nil_value_is_accepted(metar_xml: str, field: str) -> None:
    """A nil temperature, dew point or pressure passes XSD and Schematron."""
    pattern = rf"<iwxxm:{field}[^>]*>[^<]*</iwxxm:{field}>"
    xml, count = re.subn(pattern, f"<iwxxm:{field} {NIL}/>", metar_xml, count=1)
    assert count == 1
    assert _errors(xml) == []


@pytest.mark.parametrize("field", sorted(FIELDS))
def test_tc_val_strict_014_wrong_unit_is_still_rejected(metar_xml: str, field: str) -> None:
    """The same rule still names a value reported in the wrong unit, nil="false" included."""
    for nil in ("", ' xsi:nil="false"'):
        pattern = rf'<iwxxm:{field}[^>]*uom="[^"]*"[^>]*>([^<]*)<'
        xml, count = re.subn(pattern, rf'<iwxxm:{field}{nil} uom="furlong">\1<', metar_xml, count=1)
        assert count == 1
        errors = _errors(xml)
        assert len(errors) == 1
        assert errors[0].startswith(FIELDS[field])
