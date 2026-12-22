"""Offline contract: CMO CI/CD kit wiring (paths, Make, workflows).

[Corpus: tests] [Corpus: ops] [Corpus: product]
"""

from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PATHS = ROOT / "scripts" / "ci" / "cmo_regression_paths.txt"
MAKEFILE = ROOT / "Makefile"
TESTER_WF = ROOT / ".github" / "workflows" / "tester-regression.yml"
CICD = ROOT / ".github" / "workflows" / "ci-cd.yml"
LIVE = ROOT / "tests" / "live" / "test_cmo_live_api.py"

_REQUIRED_GAP_MODULES = (
    "packages/tac2iwxxm/tests/test_cmo_taf_change_heading.py",
    "packages/tac-validate/tests/test_taf_change_period_conditions.py",
    "packages/tac-validate/tests/test_cmo04_change_group_empty.py",
    "packages/tac-validate/tests/test_ts_without_cb_lint.py",
    "packages/tac2iwxxm/tests/test_soft_preview_incomplete_tokens.py",
    "packages/tac-validate/tests/test_soft_preview_cloud_solidus_lint.py",
    "packages/tac2iwxxm/tests/test_cmo_sigmet_decode_regressions.py",
    "packages/tac-validate/tests/test_cmo_sigmet_cnl_rmk.py",
    "packages/tac2iwxxm/tests/test_tc_ev_cmo_converter_harden.py",
    "packages/tac-decoding/tests/test_cmo28_caps_and_wind_plain.py",
)


def _kit_paths() -> list[str]:
    lines: list[str] = []
    for raw in PATHS.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        lines.append(line)
    return lines


def test_cmo_regression_path_list_covers_former_gaps() -> None:
    kit = set(_kit_paths())
    for rel in _REQUIRED_GAP_MODULES:
        assert rel in kit, f"missing from cmo_regression_paths.txt: {rel}"
        assert (ROOT / rel).is_file(), f"path does not exist: {rel}"


def test_makefile_exposes_cmo_targets() -> None:
    text = MAKEFILE.read_text(encoding="utf-8")
    assert "test-cmo-regression:" in text
    assert "test-e2e-cmo:" in text
    assert "test-live-cmo:" in text
    assert "cmo_regression_paths.txt" in text


def test_tester_regression_uses_make_target() -> None:
    text = TESTER_WF.read_text(encoding="utf-8")
    assert "make test-cmo-regression" in text


def test_cicd_bugs_matrix_uses_cmo_kit() -> None:
    text = CICD.read_text(encoding="utf-8")
    assert "make test-cmo-regression" in text
    assert "make test-e2e-cmo" in text
    assert "name: E2E CMO (Playwright)" in text
    assert "e2e-cmo" in text
    assert "make test-live-cmo" in text
    assert "Production smoke (live CMO)" in text


def test_live_cmo_module_exists_with_markers() -> None:
    text = LIVE.read_text(encoding="utf-8")
    assert "pytest.mark.live_api" in text
    assert "/api/v1/convert" in text
    assert "/api/v1/lint-tac" in text
    assert "CMO-08" in text or "VCSH" in text
