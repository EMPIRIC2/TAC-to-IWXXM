"""Live deploy-mark gate — the frontend shell serves the commit that CI deployed.

Staging smoke previously ran against whatever image the ingress served, so a
stuck DOKS rollout passed smoke against the previous release. The frontend
build bakes ``VITE_FRONTEND_DEPLOY_MARK`` (``github.sha``) into
``<meta name="deploy-mark">``; when ``EXPECTED_DEPLOY_MARK`` is set the shell
must serve that exact mark. Without it (canary runs) the mark only has to be
present. Requires ``LIVE_FRONTEND_URL``. [Corpus: tests] [Corpus: ops]
"""

from __future__ import annotations

import os
import re

import httpx
import pytest

pytestmark = [pytest.mark.live, pytest.mark.live_api]

META_RE = re.compile(
    r'<meta\s+name="deploy-mark"\s+content="(?P<mark>[^"]*)"', re.IGNORECASE
)
SHA_RE = re.compile(r"^[0-9a-f]{7,40}$")


def deploy_mark_from_html(html: str) -> str | None:
    """Return the ``deploy-mark`` meta content, or None when absent."""
    match = META_RE.search(html)
    return match.group("mark") if match else None


@pytest.fixture(scope="module")
def frontend_html() -> str:
    base = (os.environ.get("LIVE_FRONTEND_URL") or "").strip().rstrip("/")
    if not base:
        pytest.skip("LIVE_FRONTEND_URL not set")
    response = httpx.get(
        f"{base}/",
        timeout=30.0,
        follow_redirects=True,
        headers={"Cache-Control": "no-cache"},
    )
    assert response.status_code == 200, response.text[:300]
    return response.text


def test_shell_serves_deploy_mark(frontend_html: str) -> None:
    mark = deploy_mark_from_html(frontend_html)
    assert mark, 'frontend shell has no <meta name="deploy-mark">'
    assert "%VITE_" not in mark, f"deploy mark placeholder not substituted: {mark!r}"
    assert SHA_RE.match(mark), f"deploy mark is not a commit sha: {mark!r}"


def test_shell_serves_expected_commit(frontend_html: str) -> None:
    expected = (os.environ.get("EXPECTED_DEPLOY_MARK") or "").strip().lower()
    if not expected:
        pytest.skip("EXPECTED_DEPLOY_MARK not set (canary run)")
    mark = (deploy_mark_from_html(frontend_html) or "").lower()
    assert mark == expected, (
        f"frontend serves deploy mark {mark!r}, CI deployed {expected!r}; "
        "the rollout did not reach the ingress"
    )
