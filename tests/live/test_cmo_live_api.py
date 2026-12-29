"""Live CMO theme probes against deployed API (staging or prod).

Hits ``POST /api/v1/convert`` and ``POST /api/v1/lint-tac`` with representative
Caribbean TAC — not health-only. Auth: prefer ``DEMO_API_KEY`` / ``LIVE_API_KEY``;
JWT via ADMIN_* when API key alone is insufficient.

Invoke:
  LIVE_API_URL=https://api.staging.tac-to-iwxxm.com make test-live-cmo
  LIVE_API_URL=https://api.tac-to-iwxxm.com make test-live-cmo

[Corpus: tests] [Corpus: ops] [Corpus: api] [Corpus: product §F6]
"""

from __future__ import annotations

import os
from typing import Any

import httpx
import pytest
from _pytest.outcomes import Skipped
from tests.live_env import live_api_key_headers, live_api_url
from tests.live_fixtures import login_with_backoff, wake_live_api

pytestmark = [pytest.mark.live, pytest.mark.live_api]

_TIMEOUT = float(os.getenv("LIVE_API_TIMEOUT", "60"))

# Compact matrix: 1-2 TAC per critical CMO family (fail-closed, practical).
_HEADING_TAF = (
    "FTTX31 TTPP 081600\n\n"
    "TAF TTPP 081600Z 0818/0918 10012KT 9999 SCT022 "
    "TEMPO 0906/0912 7000 SHRA FEW012CB="
)
_EMPTY_TEMPO = "TAF TGPY 081600Z 0818/0918 11014KT 9999 FEW020 PROB40 TEMPO 0904/0910="
_VCSH_METAR = "METAR MKJP 081200Z 14008KT 9999 VCSH FEW018 30/24 Q1013="
_TS_NO_CB = (
    "TAF MWCR 081100Z 0812/0912 08009KT 9999 FEW018 SCT040 PROB30 TEMPO 0817/0822 TS="
)
_SIGMET_CNL = (
    "TTZP SIGMET A4 VALID 141815/142145 TTPP- "
    "TTZP PIARCO FIR CNL SIGMET A3 141545/142145="
)
_CAPS_METAR = "METAR TNCM 081200Z 14006KT 9999 FEW020 28/24 Q1013="
_INCOMPLETE_CLOUD = "METAR TKPK 232100Z 12012KT 9999 FEW/// 29/25 Q1013="
_RMKS_METAR = "METAR TTPP 081200Z 09008KT 9999 FEW018 29/24 Q1013 RMKS AO2="


@pytest.fixture(scope="module")
def live_base() -> str:
    explicit = os.environ.get("LIVE_API_URL", "").strip()
    if not explicit:
        pytest.skip("LIVE_API_URL not set")
    url = live_api_url()
    if "localhost" in url or "127.0.0.1" in url or "placeholder" in url:
        pytest.skip("LIVE_API_URL must point at a deployed host")
    return wake_live_api(url)


@pytest.fixture(scope="module")
def live_headers(live_base: str) -> dict[str, str]:
    headers = dict(live_api_key_headers())
    email = os.environ.get("ADMIN_EMAIL", "").strip()
    password = os.environ.get("ADMIN_PASSWORD", "").strip()
    if email and password:
        try:
            token = login_with_backoff(live_base, email, password)
            headers["Authorization"] = f"Bearer {token}"
        except (httpx.HTTPError, RuntimeError, Skipped):
            # API key alone may be enough; Auth login is optional.
            pass
    return headers


def _post(
    live_base: str, headers: dict[str, str], path: str, body: dict[str, str]
) -> dict[str, Any]:
    with httpx.Client(timeout=_TIMEOUT, follow_redirects=True) as client:
        resp = client.post(f"{live_base}{path}", headers=headers, json=body)
    assert resp.status_code == 200, f"{path} → {resp.status_code}: {resp.text[:500]}"
    return resp.json()


def _lint_codes(
    live_base: str, headers: dict[str, str], *, tac: str, product: str
) -> set[str]:
    body = _post(
        live_base, headers, "/api/v1/lint-tac", {"tac": tac, "product": product}
    )
    return {issue["code"] for issue in body["issues"]}


def _convert(
    live_base: str, headers: dict[str, str], *, tac: str, product: str
) -> dict[str, Any]:
    """Convert one report and return its entry of the answer."""
    body = _post(
        live_base,
        headers,
        "/api/v1/convert",
        {"tac": tac, "product": product, "date": "2026-06-08"},
    )
    assert len(body["reports"]) == 1, body
    return body["reports"][0]


def test_live_cmo01_heading_taf_converts(
    live_base: str, live_headers: dict[str, str]
) -> None:
    """CMO-01: WMO AHL + TAF converts on live host."""
    report = _convert(live_base, live_headers, tac=_HEADING_TAF, product="taf")
    assert "TTPP" in (report["iwxxm"] or ""), report


def test_live_cmo04_empty_tempo_lint(
    live_base: str, live_headers: dict[str, str]
) -> None:
    """CMO-04: empty TEMPO flagged via lint-tac."""
    codes = _lint_codes(live_base, live_headers, tac=_EMPTY_TEMPO, product="taf")
    assert "EMPTY_CHANGE_GROUP" in codes or "CHANGE_GROUP_EMPTY" in codes, codes


def test_live_cmo08_vcsh_not_invalid_weather(
    live_base: str, live_headers: dict[str, str]
) -> None:
    """CMO-08: VCSH must not raise INVALID_WEATHER on live lint."""
    codes = _lint_codes(live_base, live_headers, tac=_VCSH_METAR, product="metar")
    assert "INVALID_WEATHER" not in codes, codes


def test_live_cmo09_rmks_convert(live_base: str, live_headers: dict[str, str]) -> None:
    """CMO-09: RMKS METAR reaches convert without hard fail."""
    report = _convert(live_base, live_headers, tac=_RMKS_METAR, product="metar")
    assert report["iwxxm"], report


def test_live_cmo15_ts_without_cb_lint(
    live_base: str, live_headers: dict[str, str]
) -> None:
    """CMO-15: TS without CB → TS_WITHOUT_CB on live lint."""
    codes = _lint_codes(live_base, live_headers, tac=_TS_NO_CB, product="taf")
    assert "TS_WITHOUT_CB" in codes, codes


def test_live_cmo16_sigmet_cnl_converts(
    live_base: str, live_headers: dict[str, str]
) -> None:
    """CMO-16: SIGMET CNL converts; no false INVALID_SIGMET_CNL as sole blocker."""
    report = _convert(live_base, live_headers, tac=_SIGMET_CNL, product="sigmet")
    codes = {issue["code"] for issue in report["issues"]}
    assert report["iwxxm"] or "INVALID_SIGMET_CNL" not in codes, codes


def test_live_cmo25_incomplete_cloud_soft_path(
    live_base: str, live_headers: dict[str, str]
) -> None:
    """CMO-25: an incomplete cloud group gives IWXXM or named issues, not a server error."""
    report = _convert(live_base, live_headers, tac=_INCOMPLETE_CLOUD, product="metar")
    assert report["iwxxm"] or report["issues"], report


def test_live_cmo28_caps_metar_converts(
    live_base: str, live_headers: dict[str, str]
) -> None:
    """CMO-28: all-caps METAR converts on live host."""
    report = _convert(live_base, live_headers, tac=_CAPS_METAR, product="metar")
    assert "Wind" in (report["iwxxm"] or ""), report
