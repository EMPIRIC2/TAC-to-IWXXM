"""Offline regression checks for page URLs (EV-page-urls-seo).

Covers the nginx contract (per-page files, real 404, auth links), the route
table shared by app / build / sitemap / live gate, and the live-gate helpers'
success and failure modes. Live gate: ``tests/live/test_page_urls_live.py``.
[Corpus: system-spec §Page URLs] [Corpus: tests TC-EV-PAGEURL-002]
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest
from tests.live.test_page_urls_live import (
    UNKNOWN_PATHS,
    load_routes,
    page_problems,
    sitemap_problems,
)

_REPO_ROOT = Path(__file__).resolve().parents[2]
_FRONTEND = _REPO_ROOT / "apps" / "frontend"
_NGINX = (_FRONTEND / "nginx.conf").read_text(encoding="utf-8")
_SITEMAP = (_FRONTEND / "public" / "sitemap.xml").read_text(encoding="utf-8")
_ROUTES = load_routes()
_ORIGIN = _ROUTES["origin"]


def _location_block(name: str) -> str:
    match = re.search(rf"location {re.escape(name)} \{{(?P<body>[^}}]*)\}}", _NGINX)
    assert match, f"nginx.conf has no `location {name}` block"
    return match.group("body")


def _page(route: dict, *, noindex: bool | None = None) -> str:
    robots = (
        '<meta name="robots" content="noindex" />'
        if (not route["index"] if noindex is None else noindex)
        else ""
    )
    return (
        f"<html><head><title>{route['title']}</title>"
        f'<meta name="description" content="{route["description"]}" />'
        f'{robots}<link rel="canonical" href="{_ORIGIN}{route["path"]}" />'
        '</head><body><div id="root"></div></body></html>'
    )


# --- nginx contract ---------------------------------------------------------


def test_nginx_serves_page_files_and_404s_unknown_paths() -> None:
    body = _location_block("/")
    assert "try_files $uri $uri/index.html =404;" in body


def test_nginx_has_no_spa_fallback_for_unknown_paths() -> None:
    """Failure mode: `try_files … /index.html` turns every typo into a 200."""
    assert "/index.html;" not in _location_block("/")
    assert "$uri/ " not in _location_block("/"), "`$uri/` adds a 301 per page URL"


def test_nginx_404_page_is_the_not_found_shell() -> None:
    assert "error_page 404 /404.html;" in _NGINX
    assert "internal;" in _location_block("= /404.html")


def test_nginx_keeps_auth_link_paths_on_the_shell() -> None:
    assert "rewrite ^ /index.html break;" in _location_block("/auth/")


# --- route table ------------------------------------------------------------


def test_route_paths_are_unique_lowercase_and_slash_free() -> None:
    paths = [r["path"] for r in _ROUTES["routes"]]
    assert len(paths) == len(set(paths))
    for path in paths:
        assert re.fullmatch(r"/|/[a-z0-9]+(-[a-z0-9]+)*", path), path


def test_unknown_probe_paths_are_not_pages() -> None:
    paths = {r["path"] for r in _ROUTES["routes"]}
    assert paths.isdisjoint(UNKNOWN_PATHS)


def test_route_paths_do_not_shadow_static_files_or_auth() -> None:
    public = {p.name for p in (_FRONTEND / "public").iterdir()}
    for route in _ROUTES["routes"]:
        segment = route["path"].strip("/")
        assert segment not in public | {"assets", "auth", "src"}, route["path"]


def test_repo_sitemap_matches_route_table() -> None:
    assert sitemap_problems(_SITEMAP, _ROUTES) == []


# --- live-gate helpers: success ---------------------------------------------


@pytest.mark.parametrize("route", _ROUTES["routes"], ids=lambda r: r["path"])
def test_page_problems_accepts_a_correct_page(route: dict) -> None:
    assert page_problems(_page(route), route, _ORIGIN) == []


def test_page_problems_unescapes_html_entities() -> None:
    route = {**_ROUTES["routes"][0], "title": "A & B", "description": 'say "x"'}
    html = _page(route).replace("A & B", "A &amp; B").replace('"x"', "&quot;x&quot;")
    assert page_problems(html, route, _ORIGIN) == []


# --- live-gate helpers: failure modes ---------------------------------------


def test_page_problems_flags_the_convert_shell_served_for_another_page() -> None:
    """The pre-change behaviour: every URL returned the root document."""
    root = _ROUTES["routes"][0]
    live_map = next(r for r in _ROUTES["routes"] if r["view"] == "visuals")
    assert live_map["path"] == "/live-map"
    problems = page_problems(_page(root), live_map, _ORIGIN)
    assert [p.split(":")[0] for p in problems] == ["title", "description", "canonical"]


def test_page_problems_flags_missing_noindex_on_a_private_page() -> None:
    history = next(r for r in _ROUTES["routes"] if r["path"] == "/history")
    problems = page_problems(_page(history, noindex=False), history, _ORIGIN)
    assert problems == ["robots: index=False but noindex tag present=False"]


def test_page_problems_flags_noindex_on_a_public_page() -> None:
    root = _ROUTES["routes"][0]
    problems = page_problems(_page(root, noindex=True), root, _ORIGIN)
    assert problems == ["robots: index=True but noindex tag present=True"]


def test_page_problems_flags_an_empty_or_non_shell_body() -> None:
    root = _ROUTES["routes"][0]
    names = [p.split(":")[0] for p in page_problems("", root, _ORIGIN)]
    assert names == ["title", "description", "canonical", "app shell"]


def test_page_problems_flags_a_staging_canonical() -> None:
    root = _ROUTES["routes"][0]
    html = _page(root).replace(_ORIGIN, "https://app.staging.tac-to-iwxxm.com")
    assert [p.split(":")[0] for p in page_problems(html, root, _ORIGIN)] == [
        "canonical"
    ]


def test_sitemap_problems_flags_missing_extra_and_private_urls() -> None:
    one_url = f"<urlset><url><loc>{_ORIGIN}/</loc></url></urlset>"
    assert sitemap_problems(one_url, _ROUTES) != []
    with_private = _SITEMAP.replace(
        "</urlset>", f"<url><loc>{_ORIGIN}/history</loc></url></urlset>"
    )
    assert sitemap_problems(with_private, _ROUTES) != []
    assert sitemap_problems("", _ROUTES) != []
