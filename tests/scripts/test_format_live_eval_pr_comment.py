"""Sticky live-eval PR comment formatter. [Corpus: tests]"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
import scripts.ci.format_live_eval_pr_comment as fmt

REPO_ROOT = Path(__file__).resolve().parents[2]


def _summary(host: str, **totals: int) -> dict:
    base = {"passed": 0, "failed": 0, "skipped": 0, "flaky": 0}
    base.update(totals)
    return {
        "schema_version": 1,
        "host": host,
        "run_url": f"https://gh/{host}",
        "sha": "0123456789abcdef",
        "recorded_at": "2026-12-08T00:00Z",
        "suites": [{"suite": "live-api", **base}],
        "totals": base,
    }


@pytest.mark.unit
def test_load_summaries_orders_hosts_and_skips_bad_files(tmp_path: Path) -> None:
    (tmp_path / "production").mkdir()
    (tmp_path / "staging").mkdir()
    (tmp_path / "production" / "live-eval-summary-production.json").write_text(
        json.dumps(_summary("production")), encoding="utf-8"
    )
    (tmp_path / "staging" / "live-eval-summary-staging.json").write_text(
        json.dumps(_summary("staging")), encoding="utf-8"
    )
    (tmp_path / "live-eval-summary-broken.json").write_text("{", encoding="utf-8")
    (tmp_path / "live-eval-summary-v9.json").write_text(
        json.dumps({"schema_version": 9, "host": "qa"}), encoding="utf-8"
    )
    (tmp_path / "live-eval-summary-list.json").write_text("[]", encoding="utf-8")
    other = _summary("qa")
    (tmp_path / "live-eval-summary-qa.json").write_text(
        json.dumps(other), encoding="utf-8"
    )
    hosts = [d["host"] for d in fmt.load_summaries(tmp_path)]
    assert hosts == ["staging", "production", "qa"]


@pytest.mark.unit
def test_format_markdown_grades_and_tables() -> None:
    md = fmt.format_markdown(
        [
            _summary("staging", passed=10),
            _summary("production", passed=9, flaky=1),
            _summary("qa", passed=1, failed=2, skipped=3),
        ]
    )
    assert md.startswith(fmt.MARKER)
    assert "### staging (passing)" in md
    assert "### production (passing, with flaky tests)" in md
    assert "### qa (failing)" in md
    assert "`0123456`" in md
    assert "[run](https://gh/staging)" in md
    assert "on 2026-12-08T00:00Z" in md
    assert "| `live-api` | 1 | 2 | 3 | 0 |" in md
    assert "| **Total** | **1** | **2** | **3** | **0** |" in md
    assert "<!-- quality-pr-comment -->" not in md
    assert "<!-- EV-036-coverage-comment -->" not in md


@pytest.mark.unit
def test_format_markdown_without_summaries_or_meta() -> None:
    md = fmt.format_markdown([])
    assert "No live-eval summary artifact was found yet" in md
    bare = {"schema_version": 1, "host": "staging", "suites": [], "totals": {}}
    md2 = fmt.format_markdown([bare])
    assert "`unknown`, latest run." in md2
    assert "### staging (passing)" in md2


@pytest.mark.unit
def test_main_reads_dir_argument_and_default(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    (tmp_path / "live-eval-summary-staging.json").write_text(
        json.dumps(_summary("staging", passed=3)), encoding="utf-8"
    )
    assert fmt.main([str(tmp_path)]) == 0
    assert "### staging (passing)" in capsys.readouterr().out
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(fmt.sys, "argv", ["prog"])
    assert fmt.main() == 0
    assert "No live-eval summary artifact" in capsys.readouterr().out


@pytest.mark.unit
def test_ci_job_posts_with_distinct_marker() -> None:
    text = (REPO_ROOT / ".github" / "workflows" / "ci-cd.yml").read_text(
        encoding="utf-8"
    )
    assert (
        "python3 scripts/ci/format_live_eval_pr_comment.py live-eval-artifacts" in text
    )
    assert text.count("const marker = '<!-- live-eval-pr-comment -->';") == 1
