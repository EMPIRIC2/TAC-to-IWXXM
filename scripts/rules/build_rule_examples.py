#!/usr/bin/env python3
"""
Build ``config/rules/rule_examples.json`` from repo TAC fixtures and the real linter.

Every candidate TAC comes from a tracked fixture or test input. The script lints
each candidate with :func:`tac_validate.lint` under each lint profile that the
product supports. For each TAC lint code in the issue registry it keeps:

* ``fail``: a candidate for which the linter reports the code.
* ``pass``: a candidate of the same product and profile for which the linter
  does not report the code. A close edit of ``fail`` wins; otherwise the
  shortest clean report of that product.

Codes without a verified pair get no entry. The unit test
``apps/backend/tests/unit/test_rule_examples_data.py`` re-runs the linter on
every entry so the data cannot drift.

Usage::

    uv run python scripts/rules/build_rule_examples.py
"""

from __future__ import annotations

import ast
import difflib
import json
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path

from rule_example_text import edit_why, short_why
from tac_validate import lint
from tac_validate.ahl import looks_like_ahl
from tac_validate.issue_registry import ISSUES, by_code
from tac_validate.lint_profile_catalog import load_lint_profiles

REPO = Path(__file__).resolve().parents[2]
OUT = REPO / "config" / "rules" / "rule_examples.json"

TEXT_ROOTS = (
    "packages/tac-validate/tests/fixtures",
    "packages/tac2iwxxm/tests/fixtures",
    "tests/fixtures",
    "tests/regression/caribbean_tester/raw",
    "data/_test-data/golden/cases",
    "vendor/schemas/iwxxm-translation",
    "vendor/schemas/iwxxm/2025-2/IWXXM/examples",
)
PY_TEST_ROOTS = (
    "packages/tac-validate/tests",
    "packages/tac2iwxxm/tests",
    "apps/backend/tests/unit",
)
CURATED_JSON = "apps/frontend/src/data/ruleCatalogExamples.json"

MAX_LEN = 500
SHORT_LEN = 200
EDIT_RATIO = 0.75

_ADVISORY = (
    ("SWX ADVISORY", "SWXA"),
    ("TC ADVISORY", "TCA"),
    ("VA ADVISORY", "VAA"),
)
_FIRST_WORD = {"METAR": "METAR", "SPECI": "SPECI", "TAF": "TAF", "VONA": "VONA"}
_AREA = re.compile(r"\b(SIGMET|AIRMET)\b")
_REPORT_SPLIT = re.compile(r"=\s*\n\s*\n|=\s*\n(?=(?:METAR|SPECI|TAF)\b)")


@dataclass
class Linted:
    """
    One candidate TAC linted under one profile.

    Attributes
    ----------
    text : str
        Candidate TAC.
    product : str
        Product the text was linted as.
    profile : str
        Lint profile id.
    codes : dict[str, str]
        Reported code to first rendered message.
    errors : int
        Count of error-severity findings.
    total : int
        Count of all findings.
    """

    text: str
    product: str
    profile: str
    codes: dict[str, str] = field(default_factory=dict)
    errors: int = 0
    total: int = 0


def infer_product(text: str) -> str | None:
    """
    Return the TAC product a candidate text belongs to.

    Parameters
    ----------
    text : str
        Candidate TAC.

    Returns
    -------
    str or None
        Product id, or None when the text is not a recognisable TAC.
    """
    upper = text.upper()
    for marker, product in _ADVISORY:
        if marker in upper[:200]:
            return product
    lines = [ln.strip() for ln in upper.splitlines() if ln.strip()]
    if not lines:
        return None
    if looks_like_ahl(text) and len(lines) > 1:
        lines = lines[1:]
    first = lines[0].split()[0] if lines[0].split() else ""
    if first in _FIRST_WORD:
        return _FIRST_WORD[first]
    match = _AREA.search(" ".join(lines[:2]))
    return match.group(1) if match else None


def _split_reports(raw: str) -> list[str]:
    """
    Split a fixture file into single reports when it holds several.

    Parameters
    ----------
    raw : str
        File content.

    Returns
    -------
    list[str]
        Report texts (the original text first).
    """
    text = raw.strip()
    parts = [p.strip() for p in _REPORT_SPLIT.split(text) if p.strip()]
    if len(parts) <= 1:
        return [text]
    return [text, *(p if p.endswith("=") else p + "=" for p in parts)]


def _file_texts() -> list[str]:
    """
    Read candidate texts from fixture files.

    Returns
    -------
    list[str]
        Raw candidate texts.
    """
    out: list[str] = []
    for root in TEXT_ROOTS:
        for path in sorted((REPO / root).rglob("*")):
            if path.suffix.lower() not in {".tac", ".txt"} or not path.is_file():
                continue
            out.extend(
                _split_reports(path.read_text(encoding="utf-8", errors="replace"))
            )
    return out


def _py_texts() -> list[str]:
    """
    Read string literals from test modules that look like TAC.

    Returns
    -------
    list[str]
        Raw candidate texts.
    """
    out: list[str] = []
    for root in PY_TEST_ROOTS:
        for path in sorted((REPO / root).rglob("test_*.py")):
            try:
                tree = ast.parse(path.read_text(encoding="utf-8"))
            except SyntaxError:
                continue
            out.extend(
                node.value
                for node in ast.walk(tree)
                if isinstance(node, ast.Constant)
                and isinstance(node.value, str)
                and infer_product(node.value)
            )
    return out


def _curated_texts() -> list[str]:
    """
    Read the frontend curated pass/fail texts (read only) as candidate inputs.

    Returns
    -------
    list[str]
        Raw candidate texts.
    """
    path = REPO / CURATED_JSON
    rows = json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}
    return [
        str(v.get(k) or "")
        for v in rows.values()
        if isinstance(v, dict)
        for k in ("fail", "pass")
    ]


def collect_candidates() -> list[tuple[str, str]]:
    """
    Return unique ``(text, product)`` candidates within the length cap.

    Returns
    -------
    list[tuple[str, str]]
        Candidate TAC texts with their inferred product.
    """
    raw = _file_texts() + _py_texts() + _curated_texts()
    seen: set[str] = set()
    out: list[tuple[str, str]] = []
    for text in raw:
        stripped = text.strip()
        product = infer_product(stripped)
        if not product or len(stripped) > MAX_LEN or stripped in seen:
            continue
        seen.add(stripped)
        out.append((stripped, product))
    return out


def lint_all(candidates: list[tuple[str, str]]) -> list[Linted]:
    """
    Lint every candidate under every profile its product supports.

    Parameters
    ----------
    candidates : list[tuple[str, str]]
        Candidate texts with products.

    Returns
    -------
    list[Linted]
        One row per successful lint run.
    """
    profiles = load_lint_profiles()
    out: list[Linted] = []
    for text, product in candidates:
        for profile_id, spec in profiles.items():
            if product not in spec.products:
                continue
            try:
                report = lint(text, product=product, profile=profile_id)
            except ValueError:
                continue
            row = Linted(text=text, product=product, profile=profile_id)
            for issue in report.issues:
                row.codes.setdefault(issue.code, issue.message)
            row.errors = sum(1 for i in report.issues if i.severity == "error")
            row.total = len(report.issues)
            out.append(row)
    return out


def _fail_key(row: Linted) -> tuple[bool, bool, bool, int, int, int]:
    """
    Sort key: annex3 first, single short report, fewest other findings.

    Parameters
    ----------
    row : Linted
        Candidate run.

    Returns
    -------
    tuple
        Sort key.
    """
    return (
        row.profile != "annex3",
        looks_like_ahl(row.text),
        len(row.text) > SHORT_LEN,
        row.errors,
        row.total,
        len(row.text),
    )


def _pick_pass(
    fail: Linted, code: str, pool: list[Linted]
) -> tuple[Linted, bool] | None:
    """
    Choose a pass run for ``fail`` and say whether it is a close edit.

    Parameters
    ----------
    fail : Linted
        Chosen fail run.
    code : str
        Issue code.
    pool : list[Linted]
        All lint runs.

    Returns
    -------
    tuple[Linted, bool] or None
        Pass run and close-edit flag, or None when no pass exists.
    """
    options = [
        r
        for r in pool
        if r.product == fail.product
        and r.profile == fail.profile
        and code not in r.codes
        and r.text != fail.text
    ]
    if not options:
        return None
    best: tuple[float, Linted] | None = None
    for row in options:
        matcher = difflib.SequenceMatcher(None, fail.text, row.text)
        if (
            matcher.real_quick_ratio() < EDIT_RATIO
            or matcher.quick_ratio() < EDIT_RATIO
        ):
            continue
        score = matcher.ratio() - (0.1 if row.errors else 0.0)
        if score >= EDIT_RATIO and (best is None or score > best[0]):
            best = (score, row)
    if best is not None:
        return best[1], True
    clean = min(
        options,
        key=lambda r: (r.errors > 0, r.total, looks_like_ahl(r.text), len(r.text)),
    )
    return clean, False


def build_entry(code: str, runs: list[Linted]) -> dict[str, str] | None:
    """
    Build one verified example entry for ``code``.

    Parameters
    ----------
    code : str
        Issue code.
    runs : list[Linted]
        All lint runs.

    Returns
    -------
    dict[str, str] or None
        Entry, or None when no verified pair exists.
    """
    fails = sorted((r for r in runs if code in r.codes), key=_fail_key)
    for fail in fails[:5]:
        picked = _pick_pass(fail, code, runs)
        if picked is None:
            continue
        passed, close = picked
        why = edit_why(fail.text, passed.text) if close else None
        if why is None:
            why = (
                f"A {fail.product} report with no lint findings."
                if passed.total == 0
                else f"A {fail.product} report that does not trigger this rule."
            )
        return {
            "product": fail.product,
            "profile": fail.profile,
            "fail": fail.text,
            "fail_why": short_why(
                fail.codes[code], by_code(code).message_template, fail.product
            ),
            "pass": passed.text,
            "pass_why": why,
        }
    return None


def main() -> int:
    """
    Build the example file and print coverage counts.

    Returns
    -------
    int
        Process exit code.
    """
    runs = lint_all(collect_candidates())
    examples: dict[str, dict[str, str]] = {}
    for spec in sorted(ISSUES, key=lambda s: s.code):
        entry = build_entry(spec.code, runs)
        if entry is not None:
            examples[spec.code] = entry
    doc = {
        "schema_version": 1,
        "generated_by": "scripts/rules/build_rule_examples.py",
        "note": "Verified against tac_validate.lint; regenerate, do not hand-edit.",
        "examples": examples,
    }
    OUT.write_text(
        json.dumps(doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    total = len({s.code for s in ISSUES})
    sys.stdout.write(
        f"{len(examples)}/{total} lint codes have verified examples -> {OUT.relative_to(REPO)}\n"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
