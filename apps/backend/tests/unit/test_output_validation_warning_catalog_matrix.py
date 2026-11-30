"""OUTPUT_VALIDATION_WARNING catalog discoverability matrix (TC-F7-045).

Covers success / failure / validation permutations for catalog lookup and
convert soft-warning emission matching catalog metadata.

[Corpus: product §F7] [Corpus: product §F10] [Corpus: product §F15]
[Corpus: api] [Corpus: tests §TC-F7-045]
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from src.services.iwxxm_validation_catalog import (
    _load_catalog_payload,
    iwxxm_validation_catalog_rows,
)

REPO = Path(__file__).resolve().parents[4]
ISSUE_CATALOG = REPO / "config" / "rules" / "ISSUE_CATALOG.json"
ISSUE_CATALOG_MD = REPO / "config" / "rules" / "ISSUE_CATALOG.md"
IWXXM_CATALOG = REPO / "config" / "rules" / "iwxxm_validation_catalog.json"

_CODE = "OUTPUT_VALIDATION_WARNING"


def _ovw_row() -> dict:
    return next(r for r in iwxxm_validation_catalog_rows() if r["code"] == _CODE)


def test_read_query_happy_path_catalog_lists_ovw() -> None:
    """Read/query success: OVW is listed with severity and when-it-fires copy."""
    row = _ovw_row()
    text = str(row["message_template"]).lower()
    assert row["severity"] == "warning"
    assert row["family"] == "iwxxm"
    assert row["issue_type"] == "iwxxm_schema"
    assert "when it fires" in text
    assert "publish" in text
    assert "schematron" in text or "schema" in text


def test_read_query_issue_catalog_json_and_md_list_ovw() -> None:
    """Standing ISSUE_CATALOG export lists OVW (Caribbean catalog surface)."""
    payload = json.loads(ISSUE_CATALOG.read_text(encoding="utf-8"))
    codes = {row["code"] for row in payload["issues"]}
    assert _CODE in codes
    row = next(item for item in payload["issues"] if item["code"] == _CODE)
    assert row["severity"] == "warning"
    assert "when it fires" in str(row["message_template"]).lower()
    md = ISSUE_CATALOG_MD.read_text(encoding="utf-8")
    assert f"`{_CODE}`" in md
    assert "when it fires" in md.lower()


def test_create_validation_pass_json_round_trip() -> None:
    """Create + validation pass: committed JSON loads and includes OVW."""
    _load_catalog_payload.cache_clear()
    payload = json.loads(IWXXM_CATALOG.read_text(encoding="utf-8"))
    assert payload["schema_version"] == 1
    assert any(row.get("code") == _CODE for row in payload["issues"])
    rows = iwxxm_validation_catalog_rows()
    assert any(row["code"] == _CODE for row in rows)


def test_create_validation_fail_rejects_empty_issues(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Create + validation fail: empty issues list is rejected."""
    bad = tmp_path / "iwxxm_validation_catalog.json"
    bad.write_text(json.dumps({"schema_version": 1, "issues": []}), encoding="utf-8")
    monkeypatch.setattr(
        "src.services.iwxxm_validation_catalog._CATALOG_PATH",
        bad,
    )
    _load_catalog_payload.cache_clear()
    with pytest.raises(ValueError, match="must list issues"):
        _load_catalog_payload()
    _load_catalog_payload.cache_clear()


def test_create_validation_fail_rejects_non_object_root(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Create + validation fail: root JSON must be an object."""
    bad = tmp_path / "iwxxm_validation_catalog.json"
    bad.write_text(json.dumps([{"code": _CODE}]), encoding="utf-8")
    monkeypatch.setattr(
        "src.services.iwxxm_validation_catalog._CATALOG_PATH",
        bad,
    )
    _load_catalog_payload.cache_clear()
    with pytest.raises(ValueError, match="must be an object"):
        _load_catalog_payload()
    _load_catalog_payload.cache_clear()


def test_rows_skip_non_dict_and_blank_code(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Row builder skips non-dict entries and blank codes."""
    path = tmp_path / "iwxxm_validation_catalog.json"
    path.write_text(
        json.dumps(
            {
                "schema_version": 1,
                "issues": [
                    "skip-me",
                    {"severity": "warning"},
                    {
                        "code": _CODE,
                        "severity": "warning",
                        "family": "iwxxm",
                        "message_template": "when it fires — publish blocked",
                    },
                ],
            }
        ),
        encoding="utf-8",
    )
    monkeypatch.setattr(
        "src.services.iwxxm_validation_catalog._CATALOG_PATH",
        path,
    )
    _load_catalog_payload.cache_clear()
    rows = iwxxm_validation_catalog_rows()
    assert [row["code"] for row in rows] == [_CODE]
    _load_catalog_payload.cache_clear()


def test_update_validation_pass_message_stays_operator_safe() -> None:
    """Update + validation pass: catalog copy stays free of planning ids."""
    import re

    internal = re.compile(r"(?i)(\[Corpus:|docs/sessions/|ADR-\d+|EV-\d+|#\d{3,}|TC-EV|UJ-\d+|F\d{1,2}\.[a-z])")
    row = _ovw_row()
    for key in ("message_template", "source_attribution", "source_locator"):
        assert internal.search(str(row.get(key) or "")) is None


def test_update_validation_fail_missing_file(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Update + validation fail: missing catalog file fails closed."""
    missing = tmp_path / "missing.json"
    monkeypatch.setattr(
        "src.services.iwxxm_validation_catalog._CATALOG_PATH",
        missing,
    )
    _load_catalog_payload.cache_clear()
    with pytest.raises(FileNotFoundError, match="Missing IWXXM validation catalog"):
        _load_catalog_payload()
    _load_catalog_payload.cache_clear()


def test_delete_rejected_cannot_drop_ovw_from_committed_catalog() -> None:
    """Delete + rejected: committed catalog must still define OVW."""
    payload = json.loads(IWXXM_CATALOG.read_text(encoding="utf-8"))
    codes = [row.get("code") for row in payload["issues"]]
    assert _CODE in codes


def test_emit_soft_warning_matches_catalog_metadata() -> None:
    """Convert soft warning code/severity align with catalog metadata."""
    from src.models.conversion import ConversionIssueSeverity
    from src.routers.conversion_part_2 import _ConvertAccumulator

    validation_result = type(
        "R",
        (),
        {
            "all_issues": [
                type(
                    "I",
                    (),
                    {
                        "message": "schema fail",
                        "severity": "error",
                        "code": "XML_SCHEMA",
                    },
                )()
            ]
        },
    )()
    pkg_out = type("P", (), {"issues": []})()

    accumulator = _ConvertAccumulator()
    accumulator.emit_output_validation_soft_warning(
        source="unit",
        label="report",
        pkg_out=pkg_out,
        validation_result=validation_result,
    )
    codes = [issue.code for issue in accumulator.issues]
    assert _CODE in codes
    ovw = next(issue for issue in accumulator.issues if issue.code == _CODE)
    catalog = _ovw_row()
    assert ovw.severity == ConversionIssueSeverity.WARNING
    assert catalog["severity"] == "warning"
    assert ovw.severity.value == catalog["severity"]
