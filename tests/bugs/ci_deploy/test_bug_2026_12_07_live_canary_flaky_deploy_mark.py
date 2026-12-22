"""BUG-2026-12-07 — live coverage gaps left after #1804 / #1807.

Live suites ran only after a stage push or a prod deploy, so an outage between
deploys went unnoticed; Playwright ``retries: 2`` hid intermittent failures as
passes; Staging smoke ran against whatever image the ingress served (a stuck
rollout passed smoke on the previous release) and the frontend Dockerfile
dropped the ``VITE_FRONTEND_DEPLOY_MARK`` build-arg; the legacy
``e2e-tests.yml`` duplicated ci-cd e2e-smoke / e2e-cmo and was always red.

Trace: NFR-023 / EV-043 / TC-F30-012. [Corpus: tests] [Corpus: ops]
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[3]
WORKFLOWS = ROOT / ".github" / "workflows"
CI_CD = WORKFLOWS / "ci-cd.yml"
CANARY = WORKFLOWS / "live-canary.yml"
MAKEFILE = ROOT / "Makefile"
INDEX_HTML = ROOT / "apps" / "frontend" / "index.html"
DOCKERFILE = ROOT / "apps" / "frontend" / "Dockerfile"
LIVE_TEST = ROOT / "tests" / "live" / "test_deploy_mark.py"
FLAKY_SCRIPT = ROOT / "scripts" / "ci" / "check_playwright_flaky.py"
ISSUE_SCRIPT = ROOT / "scripts" / "ci" / "live_canary_issue.py"

FLAKY_CMD = (
    "python3 scripts/ci/check_playwright_flaky.py apps/e2e/test-results/results.json"
)


def _load(path: Path) -> dict[str, Any]:
    doc = yaml.safe_load(path.read_text(encoding="utf-8"))
    assert isinstance(doc, dict)
    return doc


def _triggers(doc: dict[str, Any]) -> dict[str, Any]:
    triggers = doc.get("on")
    if triggers is None:
        triggers = doc.get(True)  # PyYAML parses bare `on` as boolean
    assert isinstance(triggers, dict)
    return triggers


def _steps(job: dict[str, Any]) -> list[dict[str, Any]]:
    return [s for s in job.get("steps", []) if isinstance(s, dict)]


def _runs(job: dict[str, Any]) -> list[str]:
    return [str(s["run"]).strip() for s in _steps(job) if "run" in s]


@pytest.fixture(scope="module")
def ci_jobs() -> dict[str, Any]:
    return _load(CI_CD)["jobs"]


@pytest.fixture(scope="module")
def canary() -> dict[str, Any]:
    return _load(CANARY)


class TestScheduledLiveCanary:
    """AC1 — a cron canary probes staging and prod between deploys, one issue per host."""

    def test_canary_is_scheduled_and_dispatchable(self, canary: dict[str, Any]) -> None:
        triggers = _triggers(canary)
        crons = [c["cron"] for c in triggers["schedule"]]
        assert crons, "live canary needs a cron schedule"
        # At least every 6 hours (4+ runs per day).
        assert any(re.search(r"\*/[1-6]\b", c) for c in crons), crons
        assert "workflow_dispatch" in triggers
        assert canary["permissions"] == {"contents": "read", "issues": "write"}

    def test_canary_runs_live_suites_per_host(self, canary: dict[str, Any]) -> None:
        job = canary["jobs"]["canary"]
        runs = _runs(job)
        for cmd in (
            "make test-live-api",
            "make test-live-cmo",
            "make test-live-bulletin",
            "make test-live-deploy-mark",
        ):
            assert cmd in runs, f"missing `{cmd}` in {runs}"
        assert job["strategy"]["fail-fast"] is False
        assert "fromJSON(needs.plan.outputs.include)" in str(job["strategy"]["matrix"])
        plan = canary["jobs"]["plan"]
        plan_run = "\n".join(_runs(plan))
        for host in ("api.staging.tac-to-iwxxm.com", "api.tac-to-iwxxm.com"):
            assert host in plan_run
        # No step may soft-pass: the issue step keys off the job failure.
        assert not any(s.get("continue-on-error") for s in _steps(job))

    def test_canary_opens_one_issue_and_closes_on_green(
        self, canary: dict[str, Any]
    ) -> None:
        steps = _steps(canary["jobs"]["canary"])
        failed = next(s for s in steps if "--state failed" in str(s.get("run", "")))
        passed = next(s for s in steps if "--state passed" in str(s.get("run", "")))
        assert failed["if"] == "failure()"
        assert passed["if"] == "success()"
        assert ISSUE_SCRIPT.is_file()
        text = ISSUE_SCRIPT.read_text(encoding="utf-8")
        assert 'LABEL = "live-canary"' in text
        assert "def find_open_issue" in text


class TestFlakyPlaywrightVisible:
    """AC2 — retried-then-passed Playwright tests are reported; live reports kept 30 days."""

    @pytest.mark.parametrize("job_id", ["staging-smoke", "production-smoke"])
    def test_live_smoke_reports_flaky_and_keeps_reports(
        self, ci_jobs: dict[str, Any], job_id: str
    ) -> None:
        job = ci_jobs[job_id]
        steps = _steps(job)
        flaky = next(s for s in steps if str(s.get("run", "")).strip() == FLAKY_CMD)
        assert flaky.get("if") == "always()"
        upload = next(
            s
            for s in steps
            if str(s.get("uses", "")).startswith("actions/upload-artifact")
        )
        assert int(upload["with"]["retention-days"]) >= 30
        runs = _runs(job)
        assert runs.index("make test-live-e2e") < runs.index(FLAKY_CMD)

    def test_flaky_script_exists_and_is_non_strict_by_default(self) -> None:
        text = FLAKY_SCRIPT.read_text(encoding="utf-8")
        assert '"--strict"' in text
        assert "::warning" in text
        assert "GITHUB_STEP_SUMMARY" in text


class TestDeployMarkGate:
    """AC3 — Staging smoke asserts the shell serves the commit CI deployed."""

    def test_index_html_exposes_deploy_mark_meta(self) -> None:
        html = INDEX_HTML.read_text(encoding="utf-8")
        assert (
            '<meta name="deploy-mark" content="%VITE_FRONTEND_DEPLOY_MARK%" />' in html
        )

    def test_dockerfile_passes_deploy_mark_build_arg(self) -> None:
        text = DOCKERFILE.read_text(encoding="utf-8")
        assert "ARG VITE_FRONTEND_DEPLOY_MARK" in text
        assert "ENV VITE_FRONTEND_DEPLOY_MARK=${VITE_FRONTEND_DEPLOY_MARK}" in text

    def test_ci_builds_frontend_with_sha_mark(self, ci_jobs: dict[str, Any]) -> None:
        deploy = ci_jobs["deploy"]
        build = next(
            s
            for s in _steps(deploy)
            if str(s.get("with", {}).get("file", "")).endswith(
                "apps/frontend/Dockerfile"
            )
        )
        assert (
            "VITE_FRONTEND_DEPLOY_MARK=${{ github.sha }}" in build["with"]["build-args"]
        )

    def test_staging_smoke_checks_deploy_mark_first(
        self, ci_jobs: dict[str, Any]
    ) -> None:
        job = ci_jobs["staging-smoke"]
        assert job["env"]["EXPECTED_DEPLOY_MARK"] == "${{ github.sha }}"
        runs = _runs(job)
        assert "make test-live-deploy-mark" in runs
        assert runs.index("make test-live-deploy-mark") < runs.index(
            "make test-live-api"
        )
        step = next(
            s
            for s in _steps(job)
            if s.get("run", "").strip() == "make test-live-deploy-mark"
        )
        assert not step.get("continue-on-error")

    def test_make_target_runs_live_deploy_mark_test(self) -> None:
        text = MAKEFILE.read_text(encoding="utf-8")
        assert "\ntest-live-deploy-mark:\n" in text
        assert "pytest tests/live/test_deploy_mark.py -m live_api" in text
        assert LIVE_TEST.is_file()


class TestLegacyE2EWorkflowRetired:
    """AC4 — the always-red duplicate workflow is gone and nothing points at it."""

    def test_e2e_tests_yml_removed(self) -> None:
        assert not (WORKFLOWS / "e2e-tests.yml").exists()

    def test_no_dangling_references(self) -> None:
        for rel in ("README.md", "scripts/security/opengrep-baseline.txt"):
            assert "e2e-tests.yml" not in (ROOT / rel).read_text(encoding="utf-8"), rel


class TestLiveEvalsVisibleOnPrs:
    """AC5 — live suite outcomes are summarized per host and shown as a sticky PR comment."""

    @pytest.mark.parametrize(
        ("job_id", "host"),
        [("staging-smoke", "staging"), ("production-smoke", "production")],
    )
    def test_smoke_jobs_emit_junit_and_summary_artifact(
        self, ci_jobs: dict[str, Any], job_id: str, host: str
    ) -> None:
        job = ci_jobs[job_id]
        # Authenticated live cases need the GoTrue origin as well as ADMIN_*.
        assert job["env"]["SUPABASE_URL"] == "${{ secrets.FRONTEND_VITE_SUPABASE_URL }}"
        # Job default catches staging_smoke.sh's eval-benchmark pytest under a named row.
        assert (
            job["env"]["PYTEST_ADDOPTS"] == "--junitxml=live-eval/smoke-benchmark.xml"
        )
        for step in _steps(job):
            run = str(step.get("run", "")).strip()
            if run.startswith("make test-live-") and run != "make test-live-e2e":
                addopts = (step.get("env") or {}).get("PYTEST_ADDOPTS", "")
                assert addopts.startswith("--junitxml=live-eval/"), run
        summary = next(
            s
            for s in _steps(job)
            if "scripts/ci/live_eval_summary.py" in str(s.get("run", ""))
        )
        assert summary["if"] == "always()"
        assert f"--host {host}" in summary["run"]
        upload = next(
            s
            for s in _steps(job)
            if s.get("with", {}).get("name") == f"live-eval-summary-{host}"
        )
        assert upload["if"] == "always()"
        assert int(upload["with"]["retention-days"]) >= 90

    def test_canary_emits_summary_artifact(self, canary: dict[str, Any]) -> None:
        job = canary["jobs"]["canary"]
        assert job["env"]["SUPABASE_URL"] == "${{ secrets.FRONTEND_VITE_SUPABASE_URL }}"
        runs = "\n".join(_runs(job))
        assert "scripts/ci/live_eval_summary.py" in runs
        assert any(
            s.get("with", {}).get("name") == "live-eval-summary-${{ matrix.host }}"
            for s in _steps(job)
        )

    def test_pr_comment_job_reads_artifacts_and_posts_sticky(
        self, ci_jobs: dict[str, Any]
    ) -> None:
        job = ci_jobs["live-eval-pr-comment"]
        assert job["if"] == "github.event_name == 'pull_request'"
        assert job["permissions"] == {
            "contents": "read",
            "actions": "read",
            "pull-requests": "write",
        }
        runs = "\n".join(_runs(job))
        assert "actions/artifacts?name=live-eval-summary-${host}" in runs
        assert "scripts/ci/format_live_eval_pr_comment.py" in runs
        script = next(
            s
            for s in _steps(job)
            if str(s.get("uses", "")).startswith("actions/github-script")
        )
        assert "<!-- live-eval-pr-comment -->" in script["with"]["script"]
