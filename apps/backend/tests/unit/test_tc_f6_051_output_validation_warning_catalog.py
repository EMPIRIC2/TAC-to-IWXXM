"""OUTPUT_VALIDATION_WARNING is in the operator issue catalog (TC-F7-045).

Historical stem kept; TC-F6-051 in test-plan.csv is TAF forecast time links.
Cite TC-F7-045 for this Caribbean catalog deepen.

[Corpus: product §F7] [Corpus: product §F15] [Corpus: api] [Corpus: tests §TC-F7-045]
"""

from __future__ import annotations

import json
import re
from pathlib import Path

from src.services.iwxxm_validation_catalog import iwxxm_validation_catalog_rows

_INTERNAL = re.compile(r"(?i)(\[Corpus:|docs/sessions/|ADR-\d+|EV-\d+|#\d{3,}|TC-EV|UJ-\d+|F\d{1,2}\.[a-z])")
_REPO = Path(__file__).resolve().parents[4]
_ISSUE_CATALOG = _REPO / "config" / "rules" / "ISSUE_CATALOG.json"


def test_tc_f6_051_output_validation_warning_catalog_text() -> None:
    """The catalog describes the warning in plain language (when it fires)."""
    row = next(item for item in iwxxm_validation_catalog_rows() if item["code"] == "OUTPUT_VALIDATION_WARNING")
    text = str(row["message_template"])
    attribution = str(row["source_attribution"])
    assert row["severity"] == "warning"
    assert "validation" in text.lower()
    assert "publish" in text.lower()
    assert "when it fires" in text.lower()
    assert _INTERNAL.search(text) is None
    assert _INTERNAL.search(attribution) is None
    assert _INTERNAL.search(str(row["source_locator"])) is None
    issue_catalog = json.loads(_ISSUE_CATALOG.read_text(encoding="utf-8"))
    codes = {item["code"] for item in issue_catalog["issues"]}
    assert "OUTPUT_VALIDATION_WARNING" in codes
