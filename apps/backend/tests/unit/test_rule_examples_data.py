"""config/rules/rule_examples.json stays true to the real linter.

Every fail example must make ``tac_validate.lint`` report its code and every
pass example must not. Regenerate with ``scripts/rules/build_rule_examples.py``.

[Corpus: domain] [Corpus: tests] [Corpus: product §F15]
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from tac_validate import lint
from tac_validate.issue_registry import ISSUES

_PATH = Path(__file__).resolve().parents[4] / "config" / "rules" / "rule_examples.json"
_EXAMPLES: dict[str, dict[str, str]] = json.loads(_PATH.read_text(encoding="utf-8"))["examples"]
_LINT_CODES = {spec.code for spec in ISSUES}


def test_examples_file_is_not_empty() -> None:
    assert len(_EXAMPLES) > 0


@pytest.mark.parametrize("code", sorted(_EXAMPLES))
def test_example_pair_matches_linter(code: str) -> None:
    row = _EXAMPLES[code]
    assert code in _LINT_CODES
    for key in ("pass", "pass_why", "fail", "fail_why", "product", "profile"):
        assert row[key].strip(), key
    fail_codes = {i.code for i in lint(row["fail"], product=row["product"], profile=row["profile"]).issues}
    pass_codes = {i.code for i in lint(row["pass"], product=row["product"], profile=row["profile"]).issues}
    assert code in fail_codes
    assert code not in pass_codes
