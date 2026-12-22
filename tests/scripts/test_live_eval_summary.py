"""Live-eval summary collector — junit + Playwright JSON → schema 1. [Corpus: tests]"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
import scripts.ci.live_eval_summary as les

JUNIT_ONE = """<?xml version="1.0"?>
<testsuite name="pytest" tests="5" errors="1" failures="1" skipped="1"></testsuite>
"""
JUNIT_WRAPPED = """<?xml version="1.0"?>
<testsuites>
  <testsuite name="a" tests="3" errors="0" failures="0" skipped="0"/>
  <testsuite name="b" tests="2" errors="0" failures="0" skipped="2"/>
</testsuites>
"""


def _pw(*statuses: str) -> dict:
    return {
        "suites": [
            {
                "title": "f.spec.ts",
                "specs": [{"title": "top", "tests": [{"status": statuses[0]}]}],
                "suites": [
                    {
                        "title": "nested",
                        "specs": [
                            {"title": f"c{i}", "tests": [{"status": s}]}
                            for i, s in enumerate(statuses[1:])
                        ],
                    }
                ],
            }
        ]
    }


@pytest.mark.unit
def test_junit_counts_single_and_wrapped(tmp_path: Path) -> None:
    one = tmp_path / "one.xml"
    one.write_text(JUNIT_ONE, encoding="utf-8")
    assert les.junit_counts(one) == {
        "passed": 2,
        "failed": 2,
        "skipped": 1,
        "flaky": 0,
    }
    wrapped = tmp_path / "wrapped.xml"
    wrapped.write_text(JUNIT_WRAPPED, encoding="utf-8")
    assert les.junit_counts(wrapped) == {
        "passed": 3,
        "failed": 0,
        "skipped": 2,
        "flaky": 0,
    }


@pytest.mark.unit
def test_playwright_counts_flaky_also_pass(tmp_path: Path) -> None:
    report = tmp_path / "results.json"
    report.write_text(
        json.dumps(_pw("expected", "flaky", "skipped", "unexpected", "timedOut")),
        encoding="utf-8",
    )
    assert les.playwright_counts(report) == {
        "passed": 2,
        "failed": 2,
        "skipped": 1,
        "flaky": 1,
    }


@pytest.mark.unit
def test_build_summary_orders_suites_and_totals(tmp_path: Path) -> None:
    junit_dir = tmp_path / "live-eval"
    junit_dir.mkdir()
    (junit_dir / "live-cmo.xml").write_text(JUNIT_WRAPPED, encoding="utf-8")
    (junit_dir / "live-api.xml").write_text(JUNIT_ONE, encoding="utf-8")
    pw = tmp_path / "results.json"
    pw.write_text(json.dumps(_pw("expected", "flaky")), encoding="utf-8")
    doc = les.build_summary(
        "staging",
        junit_dir,
        pw,
        {"run_url": "u", "sha": "abc", "workflow": "w", "recorded_at": "t"},
    )
    assert doc["schema_version"] == 1
    assert doc["host"] == "staging"
    assert [s["suite"] for s in doc["suites"]] == [
        "live-api",
        "live-cmo",
        les.PLAYWRIGHT_SUITE,
    ]
    assert doc["totals"] == {"passed": 7, "failed": 2, "skipped": 3, "flaky": 1}
    # Missing Playwright report: no e2e row, no crash (canary has no browser step).
    doc2 = les.build_summary("production", junit_dir, tmp_path / "nope.json", {})
    assert [s["suite"] for s in doc2["suites"]] == ["live-api", "live-cmo"]
    doc3 = les.build_summary("production", junit_dir, None, {})
    assert len(doc3["suites"]) == 2


@pytest.mark.unit
def test_main_writes_file_with_github_meta(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    junit_dir = tmp_path / "live-eval"
    junit_dir.mkdir()
    (junit_dir / "live-api.xml").write_text(JUNIT_ONE, encoding="utf-8")
    monkeypatch.setenv("GITHUB_SERVER_URL", "https://gh.example")
    monkeypatch.setenv("GITHUB_REPOSITORY", "o/r")
    monkeypatch.setenv("GITHUB_RUN_ID", "123")
    monkeypatch.setenv("GITHUB_SHA", "deadbeef")
    monkeypatch.setenv("GITHUB_WORKFLOW", "CI/CD")
    monkeypatch.setenv("LIVE_EVAL_RECORDED_AT", "2026-12-08T00:00Z")
    out = tmp_path / "out" / "live-eval-summary-staging.json"
    rc = les.main(
        [
            "--host",
            "staging",
            "--out",
            str(out),
            "--junit-dir",
            str(junit_dir),
            "--playwright",
            str(tmp_path / "missing.json"),
        ]
    )
    assert rc == 0
    doc = json.loads(out.read_text(encoding="utf-8"))
    assert doc["run_url"] == "https://gh.example/o/r/actions/runs/123"
    assert doc["sha"] == "deadbeef"
    assert doc["recorded_at"] == "2026-12-08T00:00Z"
    assert (
        "live-eval staging: 1 suites, 2 passed, 2 failed, 1 skipped, 0 flaky"
        in capsys.readouterr().out
    )


@pytest.mark.unit
def test_main_without_github_env_has_empty_run_url(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    for k in (
        "GITHUB_REPOSITORY",
        "GITHUB_RUN_ID",
        "GITHUB_SHA",
        "GITHUB_WORKFLOW",
        "LIVE_EVAL_RECORDED_AT",
    ):
        monkeypatch.delenv(k, raising=False)
    junit_dir = tmp_path / "live-eval"
    junit_dir.mkdir()
    out = tmp_path / "s.json"
    assert (
        les.main(
            ["--host", "production", "--out", str(out), "--junit-dir", str(junit_dir)]
        )
        == 0
    )
    doc = json.loads(out.read_text(encoding="utf-8"))
    assert doc["run_url"] == ""
    assert doc["suites"] == []
