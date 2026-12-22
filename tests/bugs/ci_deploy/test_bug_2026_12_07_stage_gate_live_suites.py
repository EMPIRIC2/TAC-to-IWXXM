"""BUG-2026-12-07 — stage gate did not run the recorded live suites (#1804).

``staging-smoke`` ran only ``staging_smoke.sh`` + ``test-live-api`` +
``test-live-cmo``; ``make test-live-bulletin`` and ``make test-live-e2e`` were
manual-only and failed while CI reported green. ``production-smoke`` ran only on
``v*-deploy`` tags / dispatch, so prod was never smoke-tested by CI. The Playwright
site-terms storage state was rewritten at a fixed path on every config load, so
concurrent runs against different hosts corrupted each other's seeded origin.

Trace: NFR-023 / EV-043 / TC-F30-012. [Corpus: tests] [Corpus: ops]
"""

from __future__ import annotations

import json
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[3]
CI_CD = ROOT / ".github" / "workflows" / "ci-cd.yml"
STAGING_GATE = ROOT / "scripts" / "ci" / "staging_gate.sh"
E2E_DIR = ROOT / "apps" / "e2e"
PW_CONFIG = E2E_DIR / "playwright.config.ts"
PW_HELPER = E2E_DIR / "playwright-site-terms-storage.ts"

LEGACY_FIXED_PATH = "test-results/site-terms-storage.json"
LIVE_SUITES = ("make test-live-bulletin", "make test-live-e2e")


@pytest.fixture(scope="module")
def jobs() -> dict[str, Any]:
    doc = yaml.safe_load(CI_CD.read_text(encoding="utf-8"))
    assert isinstance(doc, dict)
    assert "jobs" in doc
    return doc["jobs"]


def _steps(job: dict[str, Any]) -> list[dict[str, Any]]:
    return [s for s in job.get("steps", []) if isinstance(s, dict)]


def _runs(job: dict[str, Any]) -> list[str]:
    return [str(s["run"]).strip() for s in _steps(job) if "run" in s]


def _uses(job: dict[str, Any]) -> list[str]:
    return [str(s["uses"]) for s in _steps(job) if "uses" in s]


def _artifact_names(job: dict[str, Any]) -> list[str]:
    return [
        str(s.get("with", {}).get("name", ""))
        for s in _steps(job)
        if str(s.get("uses", "")).startswith("actions/upload-artifact")
    ]


def _assert_live_suites(job: dict[str, Any], artifact: str) -> None:
    runs = _runs(job)
    for cmd in LIVE_SUITES:
        assert cmd in runs, f"missing step `{cmd}` in {runs}"
        step = next(s for s in _steps(job) if str(s.get("run", "")).strip() == cmd)
        # A live failure must fail the job (no soft-pass).
        assert not step.get("continue-on-error"), f"`{cmd}` must not continue-on-error"
    # Existing suites stay.
    assert "make test-live-api" in runs
    assert "make test-live-cmo" in runs
    # Playwright toolchain mirrors e2e-smoke.
    assert any(u.startswith("pnpm/action-setup") for u in _uses(job))
    assert any(u.startswith("actions/setup-node") for u in _uses(job))
    assert "pnpm --filter @metar/e2e exec playwright install chromium" in runs
    assert artifact in _artifact_names(job)
    report = next(s for s in _steps(job) if s.get("with", {}).get("name") == artifact)
    assert report.get("if") == "always()"
    assert "apps/e2e/playwright-report/" in str(report["with"]["path"])


class TestStagingSmokeRunsLiveSuites:
    """AC1 — Staging smoke runs bulletin + Playwright live e2e with report artifact."""

    def test_staging_smoke_runs_bulletin_and_live_e2e(
        self, jobs: dict[str, Any]
    ) -> None:
        job = jobs["staging-smoke"]
        assert job["name"] == "Staging smoke"
        assert job["env"]["LIVE_FRONTEND_URL"] == "https://app.staging.tac-to-iwxxm.com"
        assert job["env"]["LIVE_API_URL"] == "https://api.staging.tac-to-iwxxm.com"
        # First Staging smoke run (3fe4a500a) failed TC-EV060-1006-003: under CI the
        # spec requires the non-production logout fixture like e2e-smoke / e2e-cmo.
        assert job["env"]["E2E_LOGOUT_FIXTURE"] == "apps/e2e/fixtures/ci-logout.json"
        _assert_live_suites(job, "playwright-live-staging-report")

    def test_staging_smoke_order_keeps_curl_smoke_first(
        self, jobs: dict[str, Any]
    ) -> None:
        runs = _runs(jobs["staging-smoke"])
        assert runs.index("bash scripts/deploy/staging_smoke.sh") < runs.index(
            "make test-live-bulletin"
        )
        assert runs.index("make test-live-bulletin") < runs.index("make test-live-e2e")


class TestProductionSmokeRunsOnMainPush:
    """AC2 — Production smoke runs on push to main and on the existing tag/dispatch paths."""

    def test_production_smoke_runs_live_suites(self, jobs: dict[str, Any]) -> None:
        job = jobs["production-smoke"]
        assert job["env"]["LIVE_FRONTEND_URL"] == "https://app.tac-to-iwxxm.com"
        assert job["env"]["LIVE_API_URL"] == "https://api.tac-to-iwxxm.com"
        # First Staging smoke run (3fe4a500a) failed TC-EV060-1006-003: under CI the
        # spec requires the non-production logout fixture like e2e-smoke / e2e-cmo.
        assert job["env"]["E2E_LOGOUT_FIXTURE"] == "apps/e2e/fixtures/ci-logout.json"
        _assert_live_suites(job, "playwright-live-prod-report")

    def test_production_smoke_if_covers_main_push_and_keeps_tag_dispatch(
        self, jobs: dict[str, Any]
    ) -> None:
        job = jobs["production-smoke"]
        cond = re.sub(r"\s+", " ", str(job["if"]))
        assert "github.ref == 'refs/heads/main'" in cond
        assert "github.event_name == 'push'" in cond
        # Deploy is skipped on a bare main push; the job must still evaluate.
        assert cond.startswith("!cancelled()") or "always()" in cond
        # Main push must still demand the unit matrix and no failed Deploy.
        assert "needs.test.result == 'success'" in cond
        assert "needs.deploy.result != 'failure'" in cond
        assert "test" in job["needs"]
        assert "deploy" in job["needs"]
        # Existing triggers stay.
        assert "endsWith(github.ref_name, '-deploy')" in cond
        assert "github.event.inputs.target == 'production'" in cond
        assert "needs.deploy.result == 'success'" in cond


class TestPromoteGateRequiresStagingSmoke:
    """AC3 — stage→main promote gate requires the (now wider) Staging smoke check-run."""

    def test_staging_gate_script_requires_staging_smoke_check_run(self) -> None:
        text = STAGING_GATE.read_text(encoding="utf-8")
        assert '"Staging smoke" in (r.get("name") or "")' in text
        assert 'r.get("conclusion") == "success"' in text

    def test_staging_gate_job_runs_on_promote_prs(self, jobs: dict[str, Any]) -> None:
        job = jobs["staging-gate"]
        cond = str(job["if"])
        assert "pull_request" in cond
        assert "main" in cond
        assert "bash scripts/ci/staging_gate.sh" in _runs(job)


def _node_supports_type_stripping() -> bool:
    node = shutil.which("node")
    if not node:
        return False
    out = subprocess.run(
        [node, "--version"], capture_output=True, text=True, check=False
    )
    m = re.match(r"v(\d+)\.(\d+)", out.stdout.strip())
    if not m:
        return False
    major, minor = int(m.group(1)), int(m.group(2))
    return major > 22 or (major == 22 and minor >= 6)


class TestPlaywrightStorageStatePathPerBaseUrl:
    """AC4 — site-terms storage state is per-base-URL, outside apps/e2e/test-results."""

    def test_config_no_longer_writes_fixed_path(self) -> None:
        text = PW_CONFIG.read_text(encoding="utf-8")
        assert "site-terms-storage.json" not in text
        assert "writeSiteTermsStorageState(configuredBaseUrl)" in text
        assert "./playwright-site-terms-storage" in text

    def test_helper_keys_path_by_base_url_under_tmpdir(self) -> None:
        text = PW_HELPER.read_text(encoding="utf-8")
        assert "os.tmpdir()" in text
        assert "createHash(" in text
        assert "export function writeSiteTermsStorageState" in text
        assert "export function siteTermsStorageStatePath" in text
        # Local dev-stack origins still seeded (make test-e2e-playwright-smoke).
        assert "'http://localhost:18000'" in text
        assert "'http://127.0.0.1:18000'" in text

    def test_helper_executes_per_base_url(self, tmp_path: Path) -> None:
        if not _node_supports_type_stripping():
            pytest.skip("node >= 22.6 (type stripping) not available")
        helper_url = PW_HELPER.resolve().as_uri()
        tmp_root = json.dumps(str(tmp_path))
        script = tmp_path / "probe.mjs"
        script.write_text(
            "\n".join(
                [
                    f"const m = await import({json.dumps(helper_url)});",
                    f"const root = {tmp_root};",
                    "const staging = m.writeSiteTermsStorageState('https://app.staging.tac-to-iwxxm.com', root);",
                    "const prod = m.writeSiteTermsStorageState('https://app.tac-to-iwxxm.com', root);",
                    "const again = m.siteTermsStorageStatePath('https://app.staging.tac-to-iwxxm.com', root);",
                    "const local = m.siteTermsStorageStatePath('http://localhost:18000', root);",
                    "const dflt = m.siteTermsStorageStatePath('http://localhost:18000');",
                    "console.log(JSON.stringify({ staging, prod, again, local, dflt }));",
                ]
            ),
            encoding="utf-8",
        )
        proc = subprocess.run(
            ["node", "--experimental-strip-types", str(script)],
            capture_output=True,
            text=True,
            check=False,
            cwd=str(tmp_path),
        )
        assert proc.returncode == 0, proc.stderr
        out = json.loads(proc.stdout.strip().splitlines()[-1])
        # Stable across workers of one run; distinct between hosts.
        assert out["staging"] == out["again"]
        assert out["staging"] != out["prod"]
        assert out["staging"] != out["local"]
        for p in (out["staging"], out["prod"]):
            assert Path(p).is_file()
            assert not p.endswith(LEGACY_FIXED_PATH)
            assert str(tmp_path) in p
        # Default root is outside the repo tree.
        assert str(E2E_DIR) not in out["dflt"]
        assert not out["dflt"].endswith(LEGACY_FIXED_PATH)
        staging_state = json.loads(Path(out["staging"]).read_text(encoding="utf-8"))
        origins = {o["origin"] for o in staging_state["origins"]}
        assert "https://app.staging.tac-to-iwxxm.com" in origins
        assert "http://localhost:18000" in origins
        assert "https://app.tac-to-iwxxm.com" not in origins
        prod_state = json.loads(Path(out["prod"]).read_text(encoding="utf-8"))
        assert "https://app.tac-to-iwxxm.com" in {
            o["origin"] for o in prod_state["origins"]
        }
