#!/usr/bin/env python3
"""Surface flaky Playwright tests hidden by ``retries`` in a JSON report.

The live Playwright jobs retry twice, so a test that fails and then passes is
reported as a pass. This reads the ``json`` reporter output
(``apps/e2e/test-results/results.json`` by default), prints one GitHub warning
annotation per flaky test, writes a step-summary table, and exits non-zero only
with ``--strict`` (or when flaky count exceeds ``--max-flaky``). [Corpus: tests]

Usage:
  python3 scripts/ci/check_playwright_flaky.py [REPORT] [--strict] [--max-flaky N]
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from collections.abc import Iterator
from pathlib import Path
from typing import Any

DEFAULT_REPORT = Path("apps/e2e/test-results/results.json")
FLAKY = "flaky"


def _walk_suites(
    suites: list[dict[str, Any]], trail: tuple[str, ...]
) -> Iterator[tuple[str, dict[str, Any]]]:
    for suite in suites:
        here = (*trail, (suite.get("title") or "").strip())
        for spec in suite.get("specs", []) or []:
            path = " > ".join(t for t in (*here, spec.get("title", "")) if t)
            for test in spec.get("tests", []) or []:
                yield path, test
        yield from _walk_suites(suite.get("suites", []) or [], here)


def flaky_tests(report: dict[str, Any]) -> list[dict[str, str]]:
    """
    Return the flaky tests of a Playwright JSON report.

    Parameters
    ----------
    report : dict
        Parsed ``json`` reporter output.

    Returns
    -------
    list of dict
        One entry per flaky test: ``title``, ``project``, ``attempts``.
    """
    found: list[dict[str, str]] = []
    for title, test in _walk_suites(report.get("suites", []) or [], ()):
        if test.get("status") != FLAKY:
            continue
        results = test.get("results", []) or []
        found.append(
            {
                "title": title,
                "project": str(test.get("projectName") or test.get("projectId") or ""),
                "attempts": str(len(results)),
            }
        )
    return found


def summary_markdown(flaky: list[dict[str, str]]) -> str:
    """Step-summary markdown for the flaky list (or a green line)."""
    if not flaky:
        return "### Playwright flakiness\n\nNo flaky tests (no retried-then-passed runs).\n"
    rows = "\n".join(
        f"| {f['title']} | {f['project']} | {f['attempts']} |" for f in flaky
    )
    return (
        f"### Playwright flakiness\n\n{len(flaky)} flaky test(s) passed only after retry.\n\n"
        "| Test | Project | Attempts |\n|---|---|---|\n" + rows + "\n"
    )


def main(argv: list[str] | None = None) -> int:
    """CLI entry point; returns the process exit code."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", nargs="?", default=str(DEFAULT_REPORT))
    parser.add_argument(
        "--strict", action="store_true", help="exit 1 when any test is flaky"
    )
    parser.add_argument(
        "--max-flaky", type=int, default=None, help="exit 1 when more than N flaky"
    )
    args = parser.parse_args(argv)

    path = Path(args.report)
    if not path.is_file():
        print(
            f"::warning::Playwright JSON report not found at {path}; flakiness unknown"
        )
        return 0
    report = json.loads(path.read_text(encoding="utf-8"))
    flaky = flaky_tests(report)
    for item in flaky:
        print(
            f"::warning title=Flaky Playwright test::{item['title']} "
            f"[{item['project']}] passed only after {item['attempts']} attempts"
        )
    md = summary_markdown(flaky)
    print(md)
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as fh:
            fh.write(md)
    limit = 0 if args.strict else args.max_flaky
    if limit is not None and len(flaky) > limit:
        print(f"::error::{len(flaky)} flaky test(s) exceed the limit of {limit}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
