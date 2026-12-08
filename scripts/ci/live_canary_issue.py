#!/usr/bin/env python3
"""Open, update, or close the single ``live-canary`` issue for one host.

The Live Canary workflow probes the deployed staging and production stacks on a
schedule. On failure it must not open one issue per run: this script finds the
open issue titled for the host (label ``live-canary``), appends a comment with
the run URL, or creates the issue when none is open. On success it closes any
open canary issue for the host. Uses the ``gh`` CLI with ``GH_TOKEN``.
[Corpus: tests] [Corpus: ops]

Usage:
  HOST=staging RUN_URL=... python3 scripts/ci/live_canary_issue.py --state failed
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys

LABEL = "live-canary"
HOSTS = ("staging", "production")


def issue_title(host: str) -> str:
    """Stable title used to find the host's open canary issue."""
    return f"Live canary failing: {host}"


def failure_body(host: str, run_url: str) -> str:
    """Issue body for a new failure."""
    return (
        f"The scheduled live canary failed against **{host}**.\n\n"
        f"Run: {run_url}\n\n"
        "Suites: `make test-live-api`, `make test-live-cmo`, "
        "`make test-live-bulletin`, `make test-live-deploy-mark`.\n\n"
        "This issue is updated on each failing run and closed automatically "
        "when the host is green again. [Corpus: ops]"
    )


def _gh(args: list[str]) -> str:
    out = subprocess.run(["gh", *args], capture_output=True, text=True, check=True)
    return out.stdout


def find_open_issue(host: str, repo: str) -> int | None:
    """Return the number of the open canary issue for ``host``, if any."""
    raw = _gh(
        [
            "issue",
            "list",
            "--repo",
            repo,
            "--state",
            "open",
            "--label",
            LABEL,
            "--search",
            f'in:title "{issue_title(host)}"',
            "--json",
            "number,title",
        ]
    )
    for item in json.loads(raw or "[]"):
        if item.get("title") == issue_title(host):
            return int(item["number"])
    return None


def ensure_label(repo: str) -> None:
    """Create the canary label when missing (idempotent)."""
    subprocess.run(
        [
            "gh",
            "label",
            "create",
            LABEL,
            "--repo",
            repo,
            "--color",
            "B60205",
            "--description",
            "Scheduled live canary failure",
            "--force",
        ],
        capture_output=True,
        text=True,
        check=False,
    )


def report(host: str, state: str, run_url: str, repo: str) -> str:
    """Apply the state transition; return a one-line description of the action."""
    if host not in HOSTS:
        raise SystemExit(f"unknown host {host!r}; expected one of {HOSTS}")
    number = find_open_issue(host, repo)
    if state == "failed":
        if number is None:
            ensure_label(repo)
            _gh(
                [
                    "issue",
                    "create",
                    "--repo",
                    repo,
                    "--title",
                    issue_title(host),
                    "--label",
                    LABEL,
                    "--body",
                    failure_body(host, run_url),
                ]
            )
            return f"opened canary issue for {host}"
        _gh(
            [
                "issue",
                "comment",
                str(number),
                "--repo",
                repo,
                "--body",
                f"Still failing. Run: {run_url}",
            ]
        )
        return f"updated canary issue #{number} for {host}"
    if number is None:
        return f"no open canary issue for {host}"
    _gh(
        [
            "issue",
            "close",
            str(number),
            "--repo",
            repo,
            "--comment",
            f"Live canary green again. Run: {run_url}",
        ]
    )
    return f"closed canary issue #{number} for {host}"


def main(argv: list[str] | None = None) -> int:
    """CLI entry point; returns the process exit code."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--state", choices=("failed", "passed"), required=True)
    parser.add_argument("--host", default=os.environ.get("HOST", ""))
    parser.add_argument("--run-url", default=os.environ.get("RUN_URL", ""))
    parser.add_argument(
        "--repo", default=os.environ.get("GITHUB_REPOSITORY", "EMPIRIC2/TAC-to-IWXXM")
    )
    args = parser.parse_args(argv)
    print(report(args.host, args.state, args.run_url, args.repo))
    return 0


if __name__ == "__main__":
    sys.exit(main())
