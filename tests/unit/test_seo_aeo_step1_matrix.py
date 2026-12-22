"""Mandatory evolve-auto test matrix for SEO/AEO Step 1 visibility.

[Corpus: product] F22 privacy / terms UX; [Corpus: ops] static nginx assets.
"""

from pathlib import Path

import pytest

_REPO_ROOT = Path(__file__).resolve().parents[2]
_FRONTEND = _REPO_ROOT / "apps" / "frontend"
_INDEX = _FRONTEND / "index.html"
_ROBOTS = _FRONTEND / "public" / "robots.txt"
_SITEMAP = _FRONTEND / "public" / "sitemap.xml"
_NGINX = _FRONTEND / "nginx.conf"


@pytest.mark.parametrize(
    ("path", "needle"),
    [
        (_INDEX, 'name="description"'),
        (_INDEX, '"@type": "SoftwareApplication"'),
        (_ROBOTS, "Sitemap:"),
        (_SITEMAP, "https://app.tac-to-iwxxm.com/"),
    ],
)
def test_seo_static_assets_present(path: Path, needle: str) -> None:
    """Success: crawlable shell artifacts exist with required content."""
    text = path.read_text(encoding="utf-8")
    assert needle in text


def test_nginx_robots_sitemap_exact_match_no_spa_fallback() -> None:
    """Validation success: nginx serves missing robots/sitemap as 404."""
    text = _NGINX.read_text(encoding="utf-8")
    assert "location = /robots.txt" in text
    assert "location = /sitemap.xml" in text
    assert "try_files $uri =404" in text


def test_nginx_page_routes_served_from_per_page_files() -> None:
    """Read/query happy path: page URLs resolve to their own HTML file.

    EV-page-urls-seo replaced the catch-all SPA fallback: unknown paths are
    HTTP 404 (see tests/unit/test_frontend_page_urls.py).
    """
    text = _NGINX.read_text(encoding="utf-8")
    assert "try_files $uri $uri/index.html =404" in text
    assert "try_files $uri $uri/ /index.html" not in text
