"""T5.3 / TC-F20-005 - TAF + SPECI lint/convert + catalog GET smoke (H3-shaped).

Spec: docs/test-plan.md TC-F20-005; docs/api-contract.md §lint-issue-catalog;
execution-plan T5.3. In-process authenticated client (CI); live H3/H4-H5 reuse paths.
"""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from src.api import app
from src.utilities.security import verify_supabase_token
from tac_validate.issue_registry import ISSUES

pytestmark = [pytest.mark.integration, pytest.mark.smoke]

FIXTURES = Path(__file__).resolve().parents[4] / "packages" / "tac-validate" / "tests" / "fixtures" / "accept"
TAF_TAC = (FIXTURES / "taf_basic.tac").read_text(encoding="utf-8").strip()
SPECI_TAC = (FIXTURES / "speci_basic.tac").read_text(encoding="utf-8").strip()


@pytest.fixture
def smoke_client() -> Iterator[TestClient]:
    async def _auth_user() -> dict[str, str]:
        return {"sub": "f20-smoke-user", "aud": "test"}

    app.dependency_overrides[verify_supabase_token] = _auth_user
    client = TestClient(app)
    yield client
    app.dependency_overrides.clear()


def _multipart_post(client: TestClient, path: str, fields: dict[str, str]):
    return client.post(path, json=fields)


@pytest.mark.parametrize(
    ("product", "tac", "root_hint"),
    [
        ("TAF", TAF_TAC, "taf"),
        ("SPECI", SPECI_TAC, "speci"),
    ],
)
def test_tc_f20_005_lint_and_convert_smoke(
    smoke_client: TestClient,
    product: str,
    tac: str,
    root_hint: str,
) -> None:
    lint = _multipart_post(
        smoke_client,
        "/api/v1/lint-tac",
        {"tac": tac, "product": product},
    )
    assert lint.status_code == 200, lint.text[:500]
    lint_body = lint.json()
    assert lint_body["ok"] is True
    catalog = {row["code"] for row in smoke_client.get("/api/v1/lint-issue-catalog").json()["issues"]}
    assert {issue["code"] for issue in lint_body.get("issues", [])} <= catalog

    convert = _multipart_post(
        smoke_client,
        "/api/v1/convert",
        {"tac": tac, "product": product},
    )
    assert convert.status_code == 200, convert.text[:800]
    convert_body = convert.json()
    assert convert_body["ok"] is True
    results = convert_body["reports"]
    assert results, "convert must return at least one result"
    xml = results[0]["iwxxm"] or ""
    assert "iwxxm" in xml.lower() or "<" in xml
    assert root_hint in xml.lower()


@pytest.mark.parametrize(
    ("product", "expected_code"),
    [
        ("taf", "MISSING_VALIDITY"),
        ("speci", "MISSING_CCCC"),
    ],
)
def test_tc_f20_005_catalog_get_smoke(
    smoke_client: TestClient,
    product: str,
    expected_code: str,
) -> None:
    response = smoke_client.get("/api/v1/lint-issue-catalog")
    assert response.status_code == 200, response.text[:400]
    issues = response.json()["issues"]
    assert len(issues) >= 1
    codes = {row["code"] for row in issues}
    assert expected_code in codes
    registry = {spec.code for spec in ISSUES}
    assert {row["code"] for row in issues if row["family"] == "lint"} <= registry
