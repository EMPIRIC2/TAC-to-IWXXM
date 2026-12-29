"""The IWXXM validation issue list file: load, reject a bad file, skip bad rows.

[Corpus: api] [Corpus: product §F2]
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from src.services.iwxxm_validation_catalog import (
    _load_catalog_payload,
    iwxxm_validation_catalog_rows,
)

_CODE = "XML_SCHEMA"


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
