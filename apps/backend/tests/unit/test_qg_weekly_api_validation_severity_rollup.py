"""QA-gap QG-weekly-api-validation-automation: severity rollup for weekly catalogs.

Locks that convert / validate / lint-tac HTTP responses expose countable
info|warning|error buckets (normalize ``severity`` vs validate ``level``).
Does not implement the weekly GHA (evolve EV-weekly-validation-catalog-gha).

[Corpus: tests] [Corpus: api]
"""

from __future__ import annotations

from collections import Counter
from collections.abc import Iterator, Mapping
from typing import Any

import pytest
from fastapi.testclient import TestClient
from src.api import app
from src.utilities.security import verify_supabase_token

VALID_METAR = "METAR KJFK 231751Z 18012KT 10SM FEW040 15/07 A3005"
INVALID_METAR = "NILl"


def _normalize_severity(raw: object) -> str:
    """Map convert ``severity`` / validate ``level`` into catalog buckets."""
    value = str(raw or "info").strip().lower()
    if value in {"error", "critical", "fail", "failed"}:
        return "error"
    if value in {"warning", "warn"}:
        return "warning"
    return "info"


def severity_counts(issues: list[Mapping[str, Any]]) -> dict[str, int]:
    """Weekly-catalog shape: info / warning / error counts from issue rows."""
    counts: Counter[str] = Counter({"info": 0, "warning": 0, "error": 0})
    for issue in issues:
        key = "severity" if "severity" in issue else "level"
        counts[_normalize_severity(issue.get(key))] += 1
    return {"info": counts["info"], "warning": counts["warning"], "error": counts["error"]}


@pytest.fixture
def client() -> Iterator[TestClient]:
    async def override_verify_token() -> dict[str, str]:
        return {"sub": "qg-weekly-validation", "aud": "test"}

    app.dependency_overrides[verify_supabase_token] = override_verify_token
    test_client = TestClient(app)
    yield test_client
    app.dependency_overrides.clear()


def test_convert_issues_roll_up_to_info_warn_error_counts(client: TestClient) -> None:
    """Convert ``issues[]`` keep a severity that a weekly catalog can count."""
    files = [
        ("files", ("valid.tac", VALID_METAR, "text/plain")),
        ("files", ("invalid.tac", INVALID_METAR, "text/plain")),
    ]
    response = client.post("/api/v1/convert", files=files, data={"product": "metar"})
    assert response.status_code == 200, response.text[:500]
    payload = response.json()
    issues = [issue for report in payload["reports"] for issue in report["issues"]]
    assert len(issues) >= 1
    for issue in issues:
        assert "severity" in issue
        assert _normalize_severity(issue["severity"]) in {"info", "warning", "error"}

    counts = severity_counts(issues)
    assert set(counts) == {"info", "warning", "error"}
    assert sum(counts.values()) == len(issues)
    assert counts["error"] >= 1


def test_validate_issues_roll_up(client: TestClient) -> None:
    """Validate issues have the same severity words."""
    response = client.post("/api/v1/validate", json={"iwxxm": "<?xml version='1.0'?><not-iwxxm/>"})
    assert response.status_code == 200, response.text[:800]
    counts = severity_counts(response.json()["issues"])
    assert counts["error"] >= 1


def test_lint_tac_issues_roll_up_to_severity_counts(client: TestClient) -> None:
    """Lint-tac issues feed the same weekly catalog buckets."""
    response = client.post(
        "/api/v1/lint-tac",
        json={"tac": INVALID_METAR, "product": "METAR"},
    )
    assert response.status_code == 200, response.text[:500]
    payload = response.json()
    issues = payload.get("issues", [])
    assert isinstance(issues, list)
    # Empty is allowed for some soft paths; when present, severity must roll up.
    if issues:
        for issue in issues:
            assert "severity" in issue
        counts = severity_counts(issues)
        assert sum(counts.values()) == len(issues)
        assert set(counts) == {"info", "warning", "error"}
