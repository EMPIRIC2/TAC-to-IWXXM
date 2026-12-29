"""TC-F3-UNK-001..004 — unknown aerodrome ICAO converts with UNKNOWN_ICAO warning.

[Corpus: product §F3] Unknown designators soft-warn; they do not hard-gate convert
or alone block publish/download (severity=warning).
"""

from __future__ import annotations

from io import BytesIO
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

_KNOWN_METAR = "METAR KJFK 010000Z 00000KT CAVOK 10/08 Q1013="
_UNKNOWN_ABCD = "METAR ABCD 010000Z 00000KT CAVOK 10/08 Q1013="
_UNKNOWN_SWWW = "METAR SWWW 291400Z 01004KT 330V090 9999 VCSH FEW019CB SCT090 32/27 Q1012 NOSIG="
_UNKNOWN_SPECI = "SPECI ABCD 010000Z 00000KT CAVOK 10/08 Q1013="
_UNKNOWN_TAF = "TAF ABCD 010000Z 0100/0206 00000KT CAVOK="


def _convert(client: TestClient, *, tac: str, product: str) -> dict:
    response = client.post("/api/v1/convert", json={"tac": tac, "product": product})
    assert response.status_code == 200, response.text
    return response.json()["reports"][0]


def _issue_by_code(payload: dict, code: str) -> dict | None:
    for issue in payload.get("issues", []):
        if issue.get("code") == code:
            return issue
    return None


def test_tc_f3_unk_001_known_icao_converts_without_unknown_warning(client: TestClient) -> None:
    """Known aerodrome (KJFK) converts with no UNKNOWN_ICAO issue."""
    payload = _convert(client, tac=_KNOWN_METAR, product="METAR")
    assert payload["iwxxm"]
    assert _issue_by_code(payload, "UNKNOWN_ICAO") is None


@pytest.mark.parametrize(
    ("tac", "product", "designator"),
    [
        (_UNKNOWN_ABCD, "METAR", "ABCD"),
        (_UNKNOWN_SWWW, "METAR", "SWWW"),
        (_UNKNOWN_SPECI, "SPECI", "ABCD"),
        (_UNKNOWN_TAF, "TAF", "ABCD"),
    ],
    ids=["metar-ABCD", "metar-SWWW", "speci-ABCD", "taf-ABCD"],
)
def test_tc_f3_unk_002_unknown_icao_converts_with_warning(
    client: TestClient, tac: str, product: str, designator: str
) -> None:
    """Unknown ICAO still converts and surfaces UNKNOWN_ICAO as warning."""
    payload = _convert(client, tac=tac, product=product)
    assert payload["iwxxm"]
    issue = _issue_by_code(payload, "UNKNOWN_ICAO")
    assert issue is not None, payload.get("issues")
    assert issue.get("severity") == "warning"
    assert designator in (issue.get("message") or "")
    assert "aerodrome registry" in (issue.get("message") or "").lower()
    # Warning alone must not appear as a hard validation failure.
    assert _issue_by_code(payload, "VALIDATION_FAILED") is None


def test_tc_f3_unk_007_sigmet_skips_aerodrome_icao_gate(client: TestClient) -> None:
    """Non-aerodrome products do not run Layer 1 (no UNKNOWN_ICAO from ABCD-like tokens)."""
    # Use a known SIGMET fixture body; gate skip is the coverage target.
    sigmet = Path(__file__).resolve().parents[4] / "apps/frontend/src/fixtures/examples/bodies/sigmet_a6_1a_ts.tac"
    tac = (
        sigmet.read_text(encoding="utf-8")
        if sigmet.is_file()
        else (
            "WSSS SIGMET A01 VALID 010000/010400 WSJC-\n"
            "WSJC SINGAPORE FIR EMBD TS OBS AT 0000Z N0112 E10351 TOP FL360 MOV W 10KT NC="
        )
    )
    payload = _convert(client, tac=tac, product="SIGMET")
    assert _issue_by_code(payload, "UNKNOWN_ICAO") is None
