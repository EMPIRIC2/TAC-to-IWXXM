#!/usr/bin/env python3
"""Collect one live-eval summary JSON from pytest junit XML and Playwright JSON.

Staging smoke, Production smoke and the Live Canary run several live suites
against a deployed host. Each pytest step writes junit XML through
``PYTEST_ADDOPTS=--junitxml=live-eval/<suite>.xml``; the Playwright ``json``
reporter writes ``apps/e2e/test-results/results.json``. This script folds them
into ``live-eval-summary.json`` (schema_version 1) that the live-eval PR
comment job renders. [Corpus: tests] [Corpus: ops]

Usage:
  python3 scripts/ci/live_eval_summary.py --host staging --out live-eval/live-eval-summary.json \
      --junit-dir live-eval --playwright apps/e2e/test-results/results.json
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

SCHEMA_VERSION = 1
PLAYWRIGHT_SUITE = "live-e2e (Playwright)"


def junit_counts(path: Path) -> dict[str, int]:
    """
    Count outcomes in one junit XML file.

    Parameters
    ----------
    path : Path
        A ``--junitxml`` output file (one or more ``<testsuite>``).

    Returns
    -------
    dict
        ``passed`` / ``failed`` / ``skipped`` / ``flaky`` (always 0 for pytest).
    """
    # junit XML written by pytest in the same job (trusted); no external entities.
    root = ET.fromstring(path.read_text(encoding="utf-8"))
    suites = [root] if root.tag == "testsuite" else list(root.iter("testsuite"))
    tests = errors = failures = skipped = 0
    for suite in suites:
        tests += int(suite.get("tests", 0))
        errors += int(suite.get("errors", 0))
        failures += int(suite.get("failures", 0))
        skipped += int(suite.get("skipped", 0))
    failed = errors + failures
    return {
        "passed": max(tests - failed - skipped, 0),
        "failed": failed,
        "skipped": skipped,
        "flaky": 0,
    }


def _walk(suites: list[dict[str, Any]]) -> list[dict[str, Any]]:
    tests: list[dict[str, Any]] = []
    for suite in suites:
        for spec in suite.get("specs", []) or []:
            tests.extend(spec.get("tests", []) or [])
        tests.extend(_walk(suite.get("suites", []) or []))
    return tests


def playwright_counts(path: Path) -> dict[str, int]:
    """
    Count outcomes in a Playwright JSON report.

    Parameters
    ----------
    path : Path
        ``json`` reporter output.

    Returns
    -------
    dict
        ``passed`` / ``failed`` / ``skipped`` / ``flaky``; flaky tests also pass.
    """
    report = json.loads(path.read_text(encoding="utf-8"))
    counts = {"passed": 0, "failed": 0, "skipped": 0, "flaky": 0}
    for test in _walk(report.get("suites", []) or []):
        status = test.get("status")
        if status == "expected":
            counts["passed"] += 1
        elif status == "flaky":
            counts["passed"] += 1
            counts["flaky"] += 1
        elif status == "skipped":
            counts["skipped"] += 1
        else:
            counts["failed"] += 1
    return counts


def build_summary(
    host: str, junit_dir: Path, playwright: Path | None, meta: dict[str, str]
) -> dict[str, Any]:
    """
    Assemble the summary document.

    Parameters
    ----------
    host : str
        ``staging`` or ``production``.
    junit_dir : Path
        Directory holding ``<suite>.xml`` junit files.
    playwright : Path or None
        Playwright JSON report; skipped when missing.
    meta : dict
        ``run_url`` / ``sha`` / ``workflow`` / ``recorded_at`` as strings.

    Returns
    -------
    dict
        schema_version 1 summary with one row per suite.
    """
    suites: list[dict[str, Any]] = [
        {"suite": xml.stem, **junit_counts(xml)}
        for xml in sorted(junit_dir.glob("*.xml"))
    ]
    if playwright is not None and playwright.is_file():
        suites.append({"suite": PLAYWRIGHT_SUITE, **playwright_counts(playwright)})
    totals = {
        k: sum(s[k] for s in suites) for k in ("passed", "failed", "skipped", "flaky")
    }
    return {
        "schema_version": SCHEMA_VERSION,
        "host": host,
        **meta,
        "suites": suites,
        "totals": totals,
    }


def main(argv: list[str] | None = None) -> int:
    """CLI entry point; returns the process exit code."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--junit-dir", default="live-eval")
    parser.add_argument("--playwright", default="apps/e2e/test-results/results.json")
    args = parser.parse_args(argv)
    env = os.environ
    server = env.get("GITHUB_SERVER_URL", "https://github.com")
    repo = env.get("GITHUB_REPOSITORY", "")
    run_id = env.get("GITHUB_RUN_ID", "")
    meta = {
        "run_url": f"{server}/{repo}/actions/runs/{run_id}" if repo and run_id else "",
        "sha": env.get("GITHUB_SHA", ""),
        "workflow": env.get("GITHUB_WORKFLOW", ""),
        "recorded_at": env.get("LIVE_EVAL_RECORDED_AT", ""),
    }
    summary = build_summary(
        args.host, Path(args.junit_dir), Path(args.playwright), meta
    )
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    t = summary["totals"]
    print(
        f"live-eval {args.host}: {len(summary['suites'])} suites, "
        f"{t['passed']} passed, {t['failed']} failed, {t['skipped']} skipped, {t['flaky']} flaky"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
