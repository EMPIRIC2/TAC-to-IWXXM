"""E2E lint surfacing: POST /api/v1/lint-tac returns TS_WITHOUT_CB for MWCR TAF.

[Corpus: product §F15] [Corpus: product §F20] [Corpus: api]
"""

from __future__ import annotations

from fastapi.testclient import TestClient

_MWCR_TS_NO_CB = "TAF MWCR 081100Z 0812/0912 08009KT 9999 FEW018 SCT040 PROB30 TEMPO 0817/0822 TS="
_MWCR_TS_WITH_CB = "TAF MWCR 081100Z 0812/0912 08009KT 9999 FEW018 SCT040 PROB30 TEMPO 0817/0822 TS FEW016CB="


def _lint(client: TestClient, tac: str, product: str = "TAF") -> dict:
    response = client.post(
        "/api/v1/lint-tac",
        files={
            "manual_text": (None, tac),
            "product": (None, product),
        },
    )
    assert response.status_code == 200
    return response.json()


def test_lint_api_surfaces_ts_without_cb_fail(client: TestClient) -> None:
    payload = _lint(client, _MWCR_TS_NO_CB)
    codes = {issue["code"] for issue in payload["issues"]}
    assert "TS_WITHOUT_CB" in codes
    hit = next(i for i in payload["issues"] if i["code"] == "TS_WITHOUT_CB")
    assert hit["severity"] == "warning"
    assert hit.get("start") is not None
    assert hit.get("end") is not None


def test_lint_api_ts_with_cb_pass(client: TestClient) -> None:
    payload = _lint(client, _MWCR_TS_WITH_CB)
    codes = {issue["code"] for issue in payload["issues"]}
    assert "TS_WITHOUT_CB" not in codes
