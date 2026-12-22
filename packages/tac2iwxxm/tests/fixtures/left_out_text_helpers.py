"""Shared helpers for the tests that no report text is dropped in silence (TC-VAL-STRICT-019 and later).

[Corpus: tests]
"""

from __future__ import annotations

import re
from collections.abc import Callable
from functools import lru_cache

import yaml
from advisory_line_helpers import FIXTURES, REPO_ROOT

from tac2iwxxm import ConvertResult, convert


def left_out(result: ConvertResult, tac: str) -> list[str]:
    """Text named by the warnings; each one points at that text in the TAC."""
    found: list[str] = []
    for issue in result.issues:
        if issue.code != "TAC_TEXT_LEFT_OUT":
            continue
        assert issue.severity == "warning"
        quoted = re.search(r'text "(.*)" was left out', issue.message, re.DOTALL)
        assert quoted is not None
        assert issue.start is not None
        assert " ".join(tac[issue.start : issue.end].split()) == quoted.group(1)
        found.append(quoted.group(1))
    return found


def _strings(node: object) -> list[str]:
    if isinstance(node, str):
        return [node]
    children = node.values() if isinstance(node, dict) else node if isinstance(node, list) else []
    return [text for child in children for text in _strings(child)]


@lru_cache(maxsize=1)
def _test_data() -> dict[str, str]:
    texts: dict[str, str] = {}
    for folder in ("lint", "convert", "validate"):
        for path in sorted((REPO_ROOT / "tests/quality_matrices/testdata" / folder).rglob("*.yml")):
            for case in yaml.safe_load(path.read_text(encoding="utf-8")).get("cases") or []:
                for text in _strings([case.get("tac"), case.get("input")]):
                    texts.setdefault(text, f"{path.stem}/{case.get('bucket')}/{case.get('case_id')}")
    examples = REPO_ROOT / "vendor" / "schemas" / "iwxxm" / "2025-2" / "IWXXM" / "examples"
    for path in sorted([*FIXTURES.rglob("*.tac"), *examples.glob("*.tac"), *examples.glob("*.txt")]):
        texts.setdefault(path.read_text(encoding="utf-8", errors="replace"), path.stem)
    return texts


def reports_of_each_shape(is_wanted: Callable[[str], object]) -> dict[str, str]:
    """One report of each shape in the quality matrices, the fixtures and the WMO examples."""
    found: dict[str, tuple[str, str]] = {}
    for text, source in _test_data().items():
        if "<" not in text and is_wanted(text):
            found.setdefault(re.sub(r"\d", "#", " ".join(text.split())), (source, text))
    return dict(found.values())


def silent_numbers(tac: str, *, product: str, start: int) -> list[str]:
    """Change one digit of each number: name each place where neither the IWXXM nor a warning changes."""

    def _outcome(text: str) -> object:
        result = convert(text, product=product)
        xml = re.sub(r'uuid\.[0-9a-f-]+|(?:translat\w+Time)="[^"]*"', "", result.xml or "")
        return xml, [
            issue.message
            for issue in result.issues
            if issue.code in {"TAC_TEXT_LEFT_OUT", "REMARKS_EXCLUDED", "VONA_DUR_UNREADABLE"}
        ]

    before = _outcome(tac)
    silent = []
    for number in re.finditer(r"\d+", tac[start:]):
        at = start + number.start()
        changed = "4" if tac[at] != "4" else "3"
        if _outcome(tac[:at] + changed + tac[at + 1 :]) == before:
            silent.append(tac[max(0, at - 15) : at + 10])
    return silent
