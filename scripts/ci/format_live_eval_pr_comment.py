#!/usr/bin/env python3
"""Render the sticky live-eval PR comment from live-eval-summary JSON files.

Reads every ``live-eval-summary*.json`` under a directory (one per host, as
downloaded from the latest ``stage`` and ``main`` runs) and prints markdown
with the ``<!-- live-eval-pr-comment -->`` sticky marker. Distinct from the
quality (EV-052) and coverage (EV-036) markers. [Corpus: tests] [Corpus: ops]

Usage:
  python3 scripts/ci/format_live_eval_pr_comment.py live-eval-artifacts > live-eval-pr-comment.md
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

MARKER = "<!-- live-eval-pr-comment -->"
HOST_ORDER = ("staging", "production")


def load_summaries(root: Path) -> list[dict[str, Any]]:
    """
    Load and order the summaries under ``root``.

    Parameters
    ----------
    root : Path
        Directory searched recursively for ``live-eval-summary*.json``.

    Returns
    -------
    list of dict
        Summaries with ``schema_version`` 1, staging first, then production.
    """
    found: list[dict[str, Any]] = []
    for path in sorted(root.rglob("live-eval-summary*.json")):
        try:
            doc = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            continue
        if isinstance(doc, dict) and doc.get("schema_version") == 1:
            found.append(doc)

    def key(doc: dict[str, Any]) -> tuple[int, str]:
        host = str(doc.get("host", ""))
        rank = HOST_ORDER.index(host) if host in HOST_ORDER else len(HOST_ORDER)
        return rank, host

    return sorted(found, key=key)


def _grade(totals: dict[str, int]) -> str:
    if totals.get("failed", 0):
        return "failing"
    if totals.get("flaky", 0):
        return "passing, with flaky tests"
    return "passing"


def _host_section(doc: dict[str, Any]) -> list[str]:
    totals = doc.get("totals", {})
    sha = str(doc.get("sha", ""))[:7]
    run_url = str(doc.get("run_url", ""))
    where = f"[run]({run_url})" if run_url else "run"
    lines = [
        f"### {doc.get('host', '?')} ({_grade(totals)})",
        "",
        f"Deployed commit `{sha or 'unknown'}`, latest {where}"
        + (f" on {doc['recorded_at']}" if doc.get("recorded_at") else "")
        + ".",
        "",
        "| Suite | Passed | Failed | Skipped | Flaky |",
        "|-------|-------:|-------:|--------:|------:|",
    ]
    lines.extend(
        f"| `{suite.get('suite', '?')}` | {suite.get('passed', 0)} | {suite.get('failed', 0)} "
        f"| {suite.get('skipped', 0)} | {suite.get('flaky', 0)} |"
        for suite in doc.get("suites", [])
    )
    lines.append(
        f"| **Total** | **{totals.get('passed', 0)}** | **{totals.get('failed', 0)}** "
        f"| **{totals.get('skipped', 0)}** | **{totals.get('flaky', 0)}** |"
    )
    lines.append("")
    return lines


def format_markdown(summaries: list[dict[str, Any]]) -> str:
    """
    Render the sticky comment body.

    Parameters
    ----------
    summaries : list of dict
        Output of :func:`load_summaries`.

    Returns
    -------
    str
        Markdown that starts with the sticky marker.
    """
    lines = [
        MARKER,
        "## Live evals (deployed hosts)",
        "",
        "Results of the live suites on the most recent `stage` and `main` runs: "
        "Staging smoke, Production smoke, and the Live Canary. "
        "Skipped rows are tests that need a secret the run did not have. "
        "Flaky counts tests that passed only after a Playwright retry.",
        "",
    ]
    if not summaries:
        lines += [
            "No live-eval summary artifact was found yet. The first stage deploy "
            "that includes `scripts/ci/live_eval_summary.py` produces one.",
            "",
        ]
    for doc in summaries:
        lines += _host_section(doc)
    lines.append("_Sticky comment, updated on each PR push._")
    return "\n".join(lines) + "\n"


def main(argv: list[str] | None = None) -> int:
    """CLI entry point; returns the process exit code."""
    args = sys.argv[1:] if argv is None else argv
    root = Path(args[0]) if args else Path("live-eval-artifacts")
    sys.stdout.write(format_markdown(load_summaries(root)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
