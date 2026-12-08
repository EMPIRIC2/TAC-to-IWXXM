"""Flaky Playwright report checker — retried-then-passed tests are surfaced. [Corpus: tests]"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
import scripts.ci.check_playwright_flaky as flaky

REPO_ROOT = Path(__file__).resolve().parents[2]


def _report(*statuses: str) -> dict:
    tests = [
        {
            "status": s,
            "projectName": "chromium",
            "results": [{"status": "failed"}, {"status": "passed"}]
            if s == "flaky"
            else [{"status": "passed"}],
        }
        for s in statuses
    ]
    return {
        "suites": [
            {
                "title": "uj088.e2e.spec.ts",
                "suites": [
                    {
                        "title": "UJ-088",
                        "specs": [
                            {"title": f"case {i}", "tests": [t]}
                            for i, t in enumerate(tests)
                        ],
                    }
                ],
            }
        ]
    }


@pytest.mark.unit
def test_flaky_tests_walks_nested_suites() -> None:
    found = flaky.flaky_tests(_report("expected", "flaky", "skipped"))
    assert [f["title"] for f in found] == ["uj088.e2e.spec.ts > UJ-088 > case 1"]
    assert found[0]["attempts"] == "2"
    assert found[0]["project"] == "chromium"


@pytest.mark.unit
def test_green_report_passes_even_strict(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    # CI always sets GITHUB_STEP_SUMMARY; cover the local / no-summary path too.
    monkeypatch.delenv("GITHUB_STEP_SUMMARY", raising=False)
    path = tmp_path / "results.json"
    path.write_text(json.dumps(_report("expected", "expected")), encoding="utf-8")
    assert flaky.main([str(path), "--strict"]) == 0
    assert "No flaky tests" in capsys.readouterr().out


@pytest.mark.unit
def test_flaky_warns_by_default_and_fails_when_strict(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    path = tmp_path / "results.json"
    path.write_text(json.dumps(_report("flaky", "expected")), encoding="utf-8")
    summary = tmp_path / "summary.md"
    monkeypatch.setenv("GITHUB_STEP_SUMMARY", str(summary))
    assert flaky.main([str(path)]) == 0
    out = capsys.readouterr().out
    assert "::warning title=Flaky Playwright test::" in out
    assert "1 flaky test(s)" in summary.read_text(encoding="utf-8")
    assert flaky.main([str(path), "--strict"]) == 1
    assert flaky.main([str(path), "--max-flaky", "1"]) == 0
    assert flaky.main([str(path), "--max-flaky", "0"]) == 1


@pytest.mark.unit
def test_missing_report_is_a_warning_not_a_failure(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    assert flaky.main([str(tmp_path / "nope.json")]) == 0
    assert "flakiness unknown" in capsys.readouterr().out


@pytest.mark.unit
def test_live_smoke_jobs_run_the_checker() -> None:
    text = (REPO_ROOT / ".github" / "workflows" / "ci-cd.yml").read_text(
        encoding="utf-8"
    )
    assert text.count("python3 scripts/ci/check_playwright_flaky.py") == 2
