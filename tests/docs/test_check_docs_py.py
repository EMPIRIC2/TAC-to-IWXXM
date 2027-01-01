"""Unit tests for scripts/docs/check_docs_py.py (TC-EVDOC-001..003 fixtures)."""

from __future__ import annotations

import ast
from pathlib import Path

from scripts.docs import backfill_py_docs as bf
from scripts.docs.check_docs_py import _doc_ok_private_fn, check_file, main

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = Path(__file__).resolve().parent / "fixtures"


def test_py_ok_fixture_clean() -> None:
    """Happy-path fixture produces zero violations."""
    path = FIXTURES / "py_ok" / "sample.py"
    assert check_file(path) == []


def test_py_bad_fixture_reports_gaps() -> None:
    """Bad fixture reports missing docs / Parameters (Examples optional)."""
    path = FIXTURES / "py_bad" / "sample.py"
    issues = check_file(path)
    joined = "\n".join(issues)
    assert "bare" in joined
    assert "_no_doc" in joined
    assert "_private_missing_shape" in joined
    assert "Parameters" in joined or "missing Parameters" in joined


def test_main_ok_explicit() -> None:
    """CLI with explicit OK path exits 0."""
    assert main([str(ROOT), "--paths", str(FIXTURES / "py_ok" / "sample.py")]) == 0


def test_main_bad_explicit() -> None:
    """CLI with explicit bad path exits 1."""
    assert main([str(ROOT), "--paths", str(FIXTURES / "py_bad" / "sample.py")]) == 1


def test_check_docs_rejects_smoke_stub(tmp_path: Path) -> None:
    """check_docs_py validation failure for placeholder smoke."""
    sample = tmp_path / "smoke.py"
    sample.write_text(
        '"""Mod."""\n\n'
        "def f() -> int:\n"
        '    """Return one.\n\n'
        "    Returns\n"
        "    -------\n"
        "    int\n"
        "        One.\n\n"
        "    Examples\n"
        "    --------\n"
        "    >>> 1 + 1  # docstring smoke (f)\n"
        "    2\n"
        '    """\n'
        "    return 1\n",
        encoding="utf-8",
    )
    joined = "\n".join(check_file(sample))
    assert "placeholder doctest smoke" in joined


def test_check_docs_accepts_public_fn_without_examples(tmp_path: Path) -> None:
    """check_docs_py success when Examples omitted."""
    sample = tmp_path / "ok.py"
    sample.write_text(
        '"""Mod."""\n\n'
        "def f() -> int:\n"
        '    """Return one.\n\n'
        "    Returns\n"
        "    -------\n"
        "    int\n"
        "        One.\n"
        '    """\n'
        "    return 1\n",
        encoding="utf-8",
    )
    assert check_file(sample) == []


def test_private_fn_rejects_smoke_stub() -> None:
    """Private helpers also reject placeholder doctest smoke."""
    issues = _doc_ok_private_fn(
        "helper\n\nExamples\n--------\n>>> 1 + 1\n2\n",
        has_args=False,
        has_return=False,
    )
    assert any("placeholder doctest smoke" in i for i in issues)


def test_backfill_no_longer_injects_smoke() -> None:
    """The docstring backfill writes no placeholder example."""
    src = "def brand_new(x: int) -> int:\n    return x\n"
    updated = bf.backfill_source(src, Path("x.py"))
    assert updated is not None
    assert ">>> 1 + 1" not in updated
    assert "docstring smoke" not in updated
    assert bf.ensure_examples_in_existing(updated) == updated
    tree = ast.parse(updated)
    fn = next(n for n in tree.body if isinstance(n, ast.FunctionDef))
    assert ast.get_docstring(fn)
