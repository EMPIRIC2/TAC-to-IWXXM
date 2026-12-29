"""API lint + convert for Belize incomplete TAF issue time ``15055Z``.

[Corpus: api] [Corpus: product §F6/F10/F20] [Corpus: tests]
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from src.api import app

_TRUNCATED = "TAF MZBZ 15055Z 1512/1618 09010KT 9999 FEW020 SCT040="
_GOOD = "TAF MZBZ 151055Z 1512/1618 09010KT 9999 FEW020 SCT040="


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)


def _send(client: TestClient, route: str, tac: str) -> dict:
    response = client.post(f"/api/v1/{route}", json={"tac": tac, "product": "taf"})
    assert response.status_code == 200, response.text[:500]
    return response.json()


def test_lint_api_flags_incomplete_issue_time(client: TestClient) -> None:
    """V-: lint-tac returns INCOMPLETE_ISSUE_TIME for ``15055Z``."""
    issue = next(i for i in _send(client, "lint-tac", _TRUNCATED)["issues"] if i["code"] == "INCOMPLETE_ISSUE_TIME")
    assert "15055Z" in issue["message"]


def test_convert_api_names_the_incomplete_issue_time(client: TestClient) -> None:
    """F: convert answers ok false, names ``15055Z``, and does not invent ``151055Z``."""
    body = _send(client, "convert", _TRUNCATED)
    assert body["ok"] is False
    report = body["reports"][0]
    assert "INCOMPLETE_ISSUE_TIME" in {i["code"] for i in report["issues"]}
    assert any("15055Z" in i["message"] for i in report["issues"])
    xml = report["iwxxm"] or ""
    if "translationFailedTAC" in xml:
        assert 'translationFailedTAC="TAF MZBZ 15055Z' in xml


def test_convert_api_success_valid_issue_time(client: TestClient) -> None:
    """S / V+: valid ``151055Z`` converts successfully."""
    body = _send(client, "convert", _GOOD)
    assert body["ok"] is True
    assert "translationFailedTAC" not in body["reports"][0]["iwxxm"]
