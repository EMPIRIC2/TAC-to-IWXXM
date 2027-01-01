"""
SoT drift CI for IWXXM supported versions (S046 / EV-038 / #851 / TC-EV038-004).

Python ``iwxxm_versions/releases.py`` is the runtime source of truth. A generated committed
JSON artifact must match it; FE picker options and API defaults must agree.

Path lock (T2.1): ``apps/frontend/src/generated/iwxxm_versions.json``
Shape: ``{ "default": "<id>", "versions": [{"id", "role": "latest"|"previous"}] }``
"""

from __future__ import annotations

import json
import re
from pathlib import Path

from src.config.iwxxm_versions import DEFAULT_VERSION, SUPPORTED_VERSIONS
from src.models.public_api import ConvertOptions, ValidateRequest

_REPO_ROOT = Path(__file__).resolve().parents[4]
GENERATED_JSON = _REPO_ROOT / "apps" / "frontend" / "src" / "generated" / "iwxxm_versions.json"
_FE_SOT_UTIL = _REPO_ROOT / "apps" / "frontend" / "src" / "utils" / "iwxxmVersions.ts"


def expected_sot_payload() -> dict[str, object]:
    """Build the locked JSON shape from Python SoT ``status`` → ``role``."""
    versions: list[dict[str, str]] = []
    for version_id, meta in SUPPORTED_VERSIONS.items():
        role = str(meta.get("status", ""))
        assert role in {"latest", "previous"}, f"{version_id}: status must be latest|previous"
        versions.append({"id": version_id, "role": role})
    return {"default": DEFAULT_VERSION, "versions": versions}


def test_generated_json_exists_and_matches_python_sot() -> None:
    """Committed JSON must exist and match Python SUPPORTED_VERSIONS + DEFAULT."""
    assert GENERATED_JSON.is_file(), (
        f"Missing {GENERATED_JSON.relative_to(_REPO_ROOT)}; run: make export-iwxxm-versions (T2.2 / #851)"
    )
    loaded = json.loads(GENERATED_JSON.read_text(encoding="utf-8"))
    assert loaded == expected_sot_payload()


def test_website_reads_versions_from_the_generated_file() -> None:
    """The website takes its version list from the generated file, not from its own list."""
    util = _FE_SOT_UTIL.read_text(encoding="utf-8")
    assert "generated/iwxxm_versions.json" in util


def test_api_default_version_matches_sot_default() -> None:
    """The version that convert and validate use when none is given is DEFAULT_VERSION."""
    assert ConvertOptions(product="metar").iwxxm_version == DEFAULT_VERSION
    assert ValidateRequest(iwxxm="<a/>").iwxxm_version == DEFAULT_VERSION
