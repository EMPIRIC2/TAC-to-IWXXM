"""Live page-URL gate — each page has its own URL, and unknown URLs give 404.

The deployed frontend must serve one HTML document per page route
(``apps/frontend/src/data/appRoutes.json``) with that page's title,
description, and canonical URL. Private pages carry ``noindex``. A path that
is not a page must answer HTTP 404, not the Convert shell with 200.
Requires ``LIVE_FRONTEND_URL``. Offline checks of the helpers:
``tests/unit/test_frontend_page_urls.py``.
[Corpus: system-spec §Page URLs] [Corpus: tests TC-EV-PAGEURL-003] [Corpus: ops]
"""

from __future__ import annotations

import html as html_lib
import json
import os
import re
from pathlib import Path
from typing import Any

import httpx
import pytest

pytestmark = [pytest.mark.live, pytest.mark.live_api]

_REPO_ROOT = Path(__file__).resolve().parents[2]
ROUTES_JSON = _REPO_ROOT / "apps" / "frontend" / "src" / "data" / "appRoutes.json"

TITLE_RE = re.compile(r"<title>(?P<v>[^<]*)</title>", re.IGNORECASE)
DESCRIPTION_RE = re.compile(
    r'<meta\s+name="description"\s+content="(?P<v>[^"]*)"', re.IGNORECASE
)
CANONICAL_RE = re.compile(
    r'<link\s+rel="canonical"\s+href="(?P<v>[^"]*)"', re.IGNORECASE
)
NOINDEX_RE = re.compile(
    r'<meta\s+name="robots"\s+content="[^"]*noindex[^"]*"', re.IGNORECASE
)
LOC_RE = re.compile(r"<loc>(?P<v>[^<]+)</loc>")

#: Paths that are not pages. Old view ids and near-misses must not resolve.
UNKNOWN_PATHS = (
    "/no-such-page",
    "/visuals",
    "/catalog",
    "/stations",
    "/History",
    "/live-map/extra",
    "/quality/foo-stem",
)


def load_routes() -> dict[str, Any]:
    """Return the route table shared with the frontend."""
    return json.loads(ROUTES_JSON.read_text(encoding="utf-8"))


def _first(pattern: re.Pattern[str], html: str) -> str | None:
    match = pattern.search(html)
    return html_lib.unescape(match.group("v")) if match else None


def page_problems(html: str, route: dict[str, Any], origin: str) -> list[str]:
    """Return what is wrong with one page document (empty list = correct)."""
    problems: list[str] = []
    expected = {
        "title": (TITLE_RE, route["title"]),
        "description": (DESCRIPTION_RE, route["description"]),
        "canonical": (CANONICAL_RE, f"{origin}{route['path']}"),
    }
    for name, (pattern, want) in expected.items():
        got = _first(pattern, html)
        if got != want:
            problems.append(f"{name}: expected {want!r}, got {got!r}")
    has_noindex = bool(NOINDEX_RE.search(html))
    if has_noindex == route["index"]:
        problems.append(
            f"robots: index={route['index']} but noindex tag present={has_noindex}"
        )
    if 'id="root"' not in html:
        problems.append("app shell: no #root mount element")
    return problems


def sitemap_problems(xml: str, routes: dict[str, Any]) -> list[str]:
    """Return what is wrong with the sitemap (empty list = correct)."""
    want = [f"{routes['origin']}{r['path']}" for r in routes["routes"] if r["index"]]
    got = LOC_RE.findall(xml)
    if got != want:
        return [f"sitemap <loc> list: expected {want!r}, got {got!r}"]
    return []


@pytest.fixture(scope="module")
def base_url() -> str:
    base = (os.environ.get("LIVE_FRONTEND_URL") or "").strip().rstrip("/")
    if not base:
        pytest.skip("LIVE_FRONTEND_URL not set")
    return base


def _get(url: str) -> httpx.Response:
    return httpx.get(
        url,
        timeout=30.0,
        follow_redirects=False,
        headers={"Cache-Control": "no-cache"},
    )


_ROUTES = load_routes()


@pytest.mark.parametrize("route", _ROUTES["routes"], ids=lambda r: r["path"])
def test_page_url_serves_its_own_document(base_url: str, route: dict[str, Any]) -> None:
    response = _get(f"{base_url}{route['path']}")
    assert response.status_code == 200, (
        f"{route['path']} -> HTTP {response.status_code} "
        f"(a redirect or error here hides the page from crawlers)"
    )
    assert "text/html" in response.headers.get("content-type", "")
    assert page_problems(response.text, route, _ROUTES["origin"]) == []


@pytest.mark.parametrize("path", UNKNOWN_PATHS)
def test_unknown_path_is_http_404_with_noindex_shell(base_url: str, path: str) -> None:
    response = _get(f"{base_url}{path}")
    assert response.status_code == 404, (
        f"{path} -> HTTP {response.status_code}; an unknown path must not be a soft 404"
    )
    not_found = {**_ROUTES["notFound"], "index": False}
    problems = page_problems(response.text, not_found, _ROUTES["origin"])
    assert problems == [], problems


@pytest.mark.parametrize("path", ["/auth/callback", "/auth/confirm"])
def test_auth_link_paths_still_serve_the_shell(base_url: str, path: str) -> None:
    response = _get(f"{base_url}{path}")
    assert response.status_code == 200, f"{path} -> HTTP {response.status_code}"
    assert 'id="root"' in response.text


def test_sitemap_lists_the_indexed_pages(base_url: str) -> None:
    response = _get(f"{base_url}/sitemap.xml")
    assert response.status_code == 200
    assert sitemap_problems(response.text, _ROUTES) == []
