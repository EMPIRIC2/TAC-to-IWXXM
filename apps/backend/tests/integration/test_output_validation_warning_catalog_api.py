"""Integration: lint-issue-catalog and convert emit OVW with catalog metadata.

TC-F7-045 / Caribbean feedback lock.

[Corpus: product §F7] [Corpus: api] [Corpus: tests §TC-F7-045]
"""

from __future__ import annotations

from src.services.iwxxm_validation_catalog import iwxxm_validation_catalog_rows

_CODE = "OUTPUT_VALIDATION_WARNING"


def test_lint_issue_catalog_includes_ovw_with_when_fires(client) -> None:
    """GET /lint-issue-catalog returns OVW plain-language meaning and severity."""
    response = client.get("/api/v1/lint-issue-catalog", params={"family": "iwxxm"})
    assert response.status_code == 200, response.text
    payload = response.json()
    row = next(item for item in payload["issues"] if item["code"] == _CODE)
    catalog = next(r for r in iwxxm_validation_catalog_rows() if r["code"] == _CODE)
    assert row["severity"] == catalog["severity"] == "warning"
    assert row["family"] == "iwxxm"
    assert row["message_template"] == catalog["message_template"]
    assert "when it fires" in row["message_template"].lower()
    assert row["issue_type"] == "iwxxm_schema"


def test_lint_issue_catalog_all_families_includes_ovw(client) -> None:
    """Unfiltered catalog still exposes OVW for operator search."""
    response = client.get("/api/v1/lint-issue-catalog")
    assert response.status_code == 200, response.text
    codes = {item["code"] for item in response.json()["issues"]}
    assert _CODE in codes


def test_convert_soft_warning_matches_catalog_severity(client, monkeypatch) -> None:
    """Convert with validate_output emits OVW whose severity matches the catalog."""
    from src.schemas.validation import ValidationIssue, ValidationLayer, ValidationLevel

    class _FakeOrch:
        def validate_complete(self, **_kwargs):
            return type(
                "R",
                (),
                {
                    "is_valid": False,
                    "all_issues": [
                        ValidationIssue(
                            layer=ValidationLayer.XML_SCHEMA,
                            level=ValidationLevel.ERROR,
                            message="Schema mismatch",
                            code="XML_SCHEMA",
                        )
                    ],
                    "passed": False,
                },
            )()

    monkeypatch.setattr("src.api.get_validation_orchestrator", lambda: _FakeOrch())
    monkeypatch.setattr(
        "src.api._call_iwxxm_validate",
        lambda *_a, **_k: type("P", (), {"ok": True, "issues": []})(),
    )

    response = client.post(
        "/api/v1/convert",
        data={
            "manual_text": "METAR KJFK 010000Z 00000KT CAVOK 10/08 Q1013=",
            "product": "METAR",
            "conversion_library_id": "LIB.CONVERSION.ICAO_2025",
            "validate_output": "true",
        },
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    ovw = next(i for i in payload["issues"] if i.get("code") == _CODE)
    catalog = next(r for r in iwxxm_validation_catalog_rows() if r["code"] == _CODE)
    assert ovw["severity"] == catalog["severity"]
