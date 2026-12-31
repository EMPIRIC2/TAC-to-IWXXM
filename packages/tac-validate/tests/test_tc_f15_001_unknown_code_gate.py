"""TC-F15-001 - CI gate: every emitted Issue.code must be registered (E11-27).

Fails CI when rules emit an unknown code (F15). Complements the registry
API tests in ``test_tc_f15_001_issue_registry.py``.
"""

from __future__ import annotations

import ast
import json
from pathlib import Path

import pytest
from tac_validate import PRODUCTS, lint
from tac_validate.issue_registry import by_code
from tac_validate.models import Issue

PACKAGE_SRC = Path(__file__).resolve().parents[1] / "src" / "tac_validate"
FIXTURES = Path(__file__).resolve().parent / "fixtures"
MANIFEST_PATH = FIXTURES / "manifest.json"


def _assert_registered(code: str) -> None:
    by_code(code)  # raises KeyError if unknown


def test_unknown_code_gate_rejects_unregistered_issue() -> None:
    """Explicit gate: constructing a finding with a bogus code must fail lookup."""
    bogus = Issue(severity="error", code="NOT_REGISTERED_XYZ", message="x")
    with pytest.raises(KeyError, match=r".*"):
        _assert_registered(bogus.code)


def test_lint_fixture_emissions_are_registered() -> None:
    """Every code emitted while linting accept/negative fixtures is in the registry."""
    data = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    seen: set[str] = set()

    for case in data["accept"] + data["negative"]:
        tac = (FIXTURES / case["tac"]).read_text(encoding="utf-8")
        report = lint(tac, product=case["product"])
        for issue in report.issues:
            seen.add(issue.code)
            _assert_registered(issue.code)

    # Parse-gate edges not always covered by fixture packs.
    for tac, product in (
        ("", "METAR"),
        ("KJFK 101851Z 24008KT 10SM FEW250 15/07 A3034", "METAR"),
        ("METAR KJFK 101851Z 24008KT 10SM FEW250 15/07 A3034", "METAR"),
        ("not-a-product", "NOPE"),
    ):
        product_arg = product if product in PRODUCTS or product == "NOPE" else "METAR"
        report = (
            lint(tac, product="NOPE")  # type: ignore[arg-type]
            if product == "NOPE"
            else lint(tac, product=product_arg)
        )
        for issue in report.issues:
            seen.add(issue.code)
            _assert_registered(issue.code)

    assert seen, "expected at least one emitted lint code from fixtures/edges"


_ISSUE_BUILDERS = {"Issue", "add_token_issue", "build_issue", "issue_from"}


def _issue_codes(source: str) -> set[str]:
    """Collect the literal codes that a module passes to a function that builds an issue."""
    codes: set[str] = set()
    for node in ast.walk(ast.parse(source)):
        if not (isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in _ISSUE_BUILDERS):
            continue
        values = [keyword.value for keyword in node.keywords if keyword.arg == "code"]
        if node.func.id in {"build_issue", "issue_from"}:
            values += node.args[:1]
        codes.update(
            value.value for value in values if isinstance(value, ast.Constant) and isinstance(value.value, str)
        )
    return codes


def test_every_code_in_the_source_is_registered() -> None:
    """Every module is read, so a new file cannot raise an unknown code unseen."""
    found: set[str] = set()
    for path in PACKAGE_SRC.rglob("*.py"):
        if path.parent.name != "issue_registry":
            found |= _issue_codes(path.read_text(encoding="utf-8"))
    assert len(found) > 100, "the scan no longer recognises the calls that build issues"
    for code in sorted(found):
        _assert_registered(code)
