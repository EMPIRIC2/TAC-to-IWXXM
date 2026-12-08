"""BUG-2026-12-03 — Live map E2E on push + schedule; fail-closed stage/main.

HF-live-map-not-working AC: Playwright map smoke runs on push to stage/main
(ci-cd e2e-smoke + map-guard) and on the map-guard schedule; neither smoke job
may continue-on-error. Legacy ``e2e-tests.yml`` was retired (live-canary.yml
carries the schedule).
"""

from __future__ import annotations

from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[3]
CI_CD = ROOT / ".github" / "workflows" / "ci-cd.yml"
MAP_GUARD = ROOT / ".github" / "workflows" / "e2e-playwright-map-guard.yml"
MAKEFILE = ROOT / "Makefile"


def _triggers(doc: dict) -> dict:
    triggers = doc.get("on")
    if triggers is None:
        triggers = doc.get(True)
    assert isinstance(triggers, dict)
    return triggers


def test_ci_cd_push_covers_stage_main_e2e_smoke_fail_closed() -> None:
    doc = yaml.safe_load(CI_CD.read_text(encoding="utf-8"))
    assert isinstance(doc, dict)
    triggers = _triggers(doc)
    push = triggers.get("push")
    assert isinstance(push, dict)
    branches = push.get("branches") or []
    assert "main" in branches
    assert "stage" in branches

    smoke = (doc.get("jobs") or {}).get("e2e-smoke")
    assert isinstance(smoke, dict)
    step_blob = "\n".join(
        str(step.get("run", ""))
        for step in (smoke.get("steps") or [])
        if isinstance(step, dict)
    )
    assert "test-e2e-playwright-smoke" in step_blob
    assert "continue-on-error" not in yaml.dump(smoke)


def test_map_guard_has_schedule_and_push_fail_closed() -> None:
    assert MAP_GUARD.is_file()
    doc = yaml.safe_load(MAP_GUARD.read_text(encoding="utf-8"))
    assert isinstance(doc, dict)
    triggers = _triggers(doc)
    assert "schedule" in triggers
    push = triggers.get("push")
    assert isinstance(push, dict)
    branches = push.get("branches") or []
    assert "main" in branches
    assert "stage" in branches

    # HF-e2e-map-smoke-promote-1771: Auth bootstrap parity with ci-cd e2e-smoke.
    env = doc.get("env") or {}
    assert isinstance(env, dict)
    assert "SUPABASE_PUBLISHABLE_KEY" in env
    assert "FRONTEND_VITE_SUPABASE_URL" in env
    assert "FRONTEND_VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY" in env

    job = (doc.get("jobs") or {}).get("e2e-map-smoke")
    assert isinstance(job, dict)
    step_blob = "\n".join(
        str(step.get("run", ""))
        for step in (job.get("steps") or [])
        if isinstance(step, dict)
    )
    assert "test-e2e-playwright-smoke" in step_blob
    assert "continue-on-error" not in yaml.dump(job)


def test_smoke_makefile_includes_f37_live_map_spec() -> None:
    makefile = MAKEFILE.read_text(encoding="utf-8")
    smoke_recipe = makefile.split("test-e2e-playwright-smoke:", 1)[1].split(
        "\ntest-e2e-", 1
    )[0]
    assert "f37-live-map.e2e.spec.ts" in smoke_recipe
