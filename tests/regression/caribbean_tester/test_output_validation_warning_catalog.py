"""Caribbean lock: OUTPUT_VALIDATION_WARNING is listed in ISSUE_CATALOG.

TC-F7-045 / Caribbean NMHS feedback — operators must find the code in the
standing validation issue catalog with plain-language meaning and when it fires.

[Corpus: product §F7] [Corpus: product §F15] [Corpus: domain] [Corpus: tests]
"""

from __future__ import annotations

import json
from pathlib import Path

_REPO = Path(__file__).resolve().parents[3]
_ISSUE_CATALOG = _REPO / "config" / "rules" / "ISSUE_CATALOG.json"
_ISSUE_CATALOG_MD = _REPO / "config" / "rules" / "ISSUE_CATALOG.md"
_IWXXM_CATALOG = _REPO / "config" / "rules" / "iwxxm_validation_catalog.json"
_CODE = "OUTPUT_VALIDATION_WARNING"


def test_caribbean_issue_catalog_lists_output_validation_warning() -> None:
    """ISSUE_CATALOG.json and .md list OVW with severity warning and when-it-fires copy."""
    payload = json.loads(_ISSUE_CATALOG.read_text(encoding="utf-8"))
    row = next(item for item in payload["issues"] if item["code"] == _CODE)
    assert row["severity"] == "warning"
    text = str(row["message_template"]).lower()
    assert "when it fires" in text
    assert "publish" in text
    md = _ISSUE_CATALOG_MD.read_text(encoding="utf-8")
    assert f"`{_CODE}`" in md
    assert "when it fires" in md.lower()


def test_caribbean_iwxxm_validation_catalog_matches_issue_catalog() -> None:
    """API/UI source JSON and ISSUE_CATALOG share the same OVW meaning."""
    iwxxm = json.loads(_IWXXM_CATALOG.read_text(encoding="utf-8"))
    issue = json.loads(_ISSUE_CATALOG.read_text(encoding="utf-8"))
    iw_row = next(item for item in iwxxm["issues"] if item["code"] == _CODE)
    cat_row = next(item for item in issue["issues"] if item["code"] == _CODE)
    assert iw_row["severity"] == cat_row["severity"] == "warning"
    assert iw_row["message_template"] == cat_row["message_template"]
