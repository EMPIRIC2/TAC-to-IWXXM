"""TC-EV050-008 / AC8 - true-error profile fixes + regressions (S059)."""

from __future__ import annotations

import json
from pathlib import Path

from tac_validate import lint

FIXTURES = Path(__file__).resolve().parent / "fixtures"
MANIFEST = json.loads((FIXTURES / "manifest.json").read_text(encoding="utf-8"))


def test_invalid_remark_is_an_error() -> None:
    errors = list(MANIFEST.get("remark_errors", []))
    assert errors
    case = errors[0]
    tac = (FIXTURES / str(case["tac"])).read_text(encoding="utf-8")
    product = str(case["product"])
    report = lint(tac, product=product, profile="annex3")
    assert report.ok is False
    assert "INVALID_REMARK" in {i.code for i in report.issues if i.severity == "error"}
