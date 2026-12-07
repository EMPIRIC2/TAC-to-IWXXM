"""Nginx static SEO paths must 404 when missing, not SPA-fallback."""

from pathlib import Path

_REPO_ROOT = Path(__file__).resolve().parents[2]
_NGINX_CONF = _REPO_ROOT / "apps" / "frontend" / "nginx.conf"


def test_nginx_robots_and_sitemap_use_exact_match_404() -> None:
    text = _NGINX_CONF.read_text(encoding="utf-8")
    assert "location = /robots.txt" in text
    assert "location = /sitemap.xml" in text
    assert "try_files $uri =404" in text
