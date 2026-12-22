"""The backend integration folders run in CI and cannot skip silently. [Corpus: tests]"""

from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def test_backend_job_runs_the_integration_target() -> None:
    workflow = (ROOT / ".github/workflows/ci-cd.yml").read_text(encoding="utf-8")
    step = workflow.split("- name: Run backend integration tests", 1)[1]
    assert "matrix.package == 'backend'" in step[:200]
    assert "run: make test-integration-backend" in step[:200]


def test_target_leaves_out_only_the_documented_paths() -> None:
    makefile = (ROOT / "Makefile").read_text(encoding="utf-8")
    recipe = makefile.split("\ntest-integration-backend:\n", 1)[1].split("\n\n", 1)[0]
    assert set(re.findall(r"--ignore(?:-glob)?=(\S+)", recipe)) == {
        "tests/unit",
        "tests/contract",
        "tests/live",
        "'*_pg.py'",
    }
    assert '-m "not live_api"' in recipe
