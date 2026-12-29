"""H7 / TC-LIVE-F6-030 live bulletin gate (T4.9 / T7.3).

Requires LIVE_API_URL (or STAGING_API_URL) and a JWT from live login when auth
is enforced. Skips when live URL is unset.
"""

from __future__ import annotations

import os
from pathlib import Path

import httpx
import pytest
from tests.live_fixtures import login_with_backoff

FIXTURE = (
    Path(__file__).resolve().parents[1]
    / "fixtures"
    / "live"
    / "metar_multi_ahl_bulletin.txt"
)

pytestmark = [pytest.mark.live, pytest.mark.live_api]


def _live_api_base() -> str | None:
    return os.environ.get("LIVE_API_URL") or os.environ.get("STAGING_API_URL")


@pytest.fixture(scope="module")
def live_api() -> str:
    base = _live_api_base()
    if not base:
        pytest.skip("LIVE_API_URL / STAGING_API_URL not set")
    return base.rstrip("/")


@pytest.fixture(scope="module")
def live_token(live_api: str) -> str | None:
    email = os.environ.get("ADMIN_EMAIL")
    password = os.environ.get("ADMIN_PASSWORD")
    if not email or not password:
        return None
    return login_with_backoff(live_api, email, password)


def test_tc_live_f6_030_convert_bulletin(live_api: str, live_token: str | None) -> None:
    """A bulletin file sent to ``/convert`` gives one entry per report."""
    if not FIXTURE.is_file():
        pytest.fail(f"missing H7 fixture: {FIXTURE}")
    bulletin = FIXTURE.read_bytes()
    headers = {}
    if live_token:
        headers["Authorization"] = f"Bearer {live_token}"
    with httpx.Client(timeout=60.0) as client:
        resp = client.post(
            f"{live_api}/api/v1/convert",
            headers=headers,
            files={"files": ("metar_multi_ahl_bulletin.txt", bulletin, "text/plain")},
            data={"product": "metar"},
        )
    if resp.status_code in {401, 403} and not live_token:
        pytest.skip("live convert requires auth; set ADMIN_EMAIL/ADMIN_PASSWORD")
    assert resp.status_code == 200, resp.text[:500]
    reports = resp.json()["reports"]
    assert len(reports) == bulletin.count(b"=")
    assert all(report["iwxxm"] for report in reports), reports
