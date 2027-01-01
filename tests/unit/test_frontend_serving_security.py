"""The website image: security headers, non-root nginx, and fonts from the site.

[Corpus: system-spec §Page URLs] [Corpus: tests TC-SERVE-001] [Corpus: tests TC-SERVE-002]
"""

from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path
from urllib.parse import urlsplit

import pytest
import yaml

_ROOT = Path(__file__).resolve().parents[2]
_FRONTEND = _ROOT / "apps" / "frontend"
_NGINX = (_FRONTEND / "nginx.conf").read_text(encoding="utf-8")
_DOCKERFILE = (_FRONTEND / "Dockerfile").read_text(encoding="utf-8")
_ROLLOUT = (_ROOT / "scripts/deploy/doks_rollout_images.sh").read_text(encoding="utf-8")
_BASE = _ROOT / "config/deploy/doks/base"


def _csp() -> dict[str, list[str]]:
    match = re.search(r'add_header Content-Security-Policy "([^"]+)" always;', _NGINX)
    assert match, "nginx.conf sends no Content-Security-Policy"
    parts = [d.split() for d in match.group(1).split(";")]
    return {words[0]: words[1:] for words in parts}


def _connect_src(config: Path) -> list[str]:
    script = _FRONTEND / "nginx-connect-src.envsh"
    result = subprocess.run(
        ["sh", "-ec", '. "$1" >/dev/null; printf %s "$CSP_CONNECT_SRC"', "sh", script],
        env={"PATH": "/usr/bin:/bin", "FRONTEND_CONFIG_JSON": str(config)},
        capture_output=True,
        text=True,
        check=True,
    )
    return result.stdout.split()


def _frontend_container() -> dict:
    text = (_BASE / "deployment-frontend.yaml").read_text(encoding="utf-8")
    return yaml.safe_load(text)["spec"]["template"]["spec"]["containers"][0]


def _rollout_container() -> dict:
    match = re.search(
        r'patch "deploy/metar-frontend".*?<<EOF\n(.*?)\nEOF', _ROLLOUT, re.DOTALL
    )
    assert match, "the rollout script does not patch the frontend port"
    patch = yaml.safe_load(match.group(1).replace("\\$", "$"))
    return patch["spec"]["template"]["spec"]["containers"][0]


def test_policy_runs_only_scripts_of_the_site_and_forbids_framing() -> None:
    csp = _csp()
    assert csp["default-src"] == ["'self'"]
    assert csp["script-src"] == ["'self'"]
    assert csp["frame-ancestors"] == ["'none'"]
    assert csp["object-src"] == ["'none'"]
    assert csp["connect-src"] == ["'self'", "${CSP_CONNECT_SRC}"]


def test_policy_allows_the_map_tiles_with_a_referer() -> None:
    source = (_FRONTEND / "src/utils/mapTileAttribution.ts").read_text(encoding="utf-8")
    match = re.search(r"OSM_TILE_URL = '(https://[^/]+)/", source)
    assert match
    assert match.group(1) in _csp()["img-src"]
    assert (
        'add_header Referrer-Policy "strict-origin-when-cross-origin" always;' in _NGINX
    )


def test_headers_are_set_once_for_the_server_and_never_in_a_location() -> None:
    """Failure mode: one add_header in a location drops all the others there."""
    assert 'add_header X-Content-Type-Options "nosniff" always;' in _NGINX
    for body in re.findall(r"location [^{]*\{([^}]*)\}", _NGINX):
        assert "add_header" not in body


@pytest.mark.parametrize("name", ["local", "staging", "prod", "e2e"])
def test_connect_src_has_the_api_and_supabase_of_each_profile(name: str) -> None:
    profile = _ROOT / f"config/deploy/profiles/{name}.json"
    config = json.loads(profile.read_text(encoding="utf-8"))
    expected = {config["api"]["baseUrl"], config["supabase"]["url"]}
    assert set(_connect_src(profile)) == expected


def test_connect_src_has_the_sentry_host_without_its_key(tmp_path: Path) -> None:
    config = tmp_path / "config.json"
    dsn = "https://public@o1.ingest.sentry.io/42"
    config.write_text(
        json.dumps({"api": {"baseUrl": "https://api.test/v1"}, "sentryDsn": dsn})
    )
    assert _connect_src(config) == ["https://api.test", "https://o1.ingest.sentry.io"]


def test_connect_src_is_empty_when_the_config_has_no_host(tmp_path: Path) -> None:
    config = tmp_path / "config.json"
    config.write_text('{"api": {"baseUrl": ""}}')
    assert _connect_src(config) == []


def test_every_image_stage_that_starts_a_server_is_not_root() -> None:
    dev, _builder, production = re.split(r"^FROM ", _DOCKERFILE, flags=re.MULTILINE)[1:]
    assert dev.index("\nUSER node\n") < dev.index("\nCMD ")
    assert "\nUSER 101\n" in production
    baseline = _ROOT / "scripts/security/opengrep-baseline.txt"
    assert "apps/frontend/Dockerfile" not in baseline.read_text(encoding="utf-8")


def test_image_manifest_and_rollout_use_the_same_port_and_limits() -> None:
    """Failure mode: CD changes the image only, and the probes stay on the old port."""
    manifest, rollout = _frontend_container(), _rollout_container()
    port = manifest["ports"][0]["containerPort"]
    assert f"\n    listen {port};" in _NGINX
    assert f"\nEXPOSE {port}\n" in _DOCKERFILE
    assert rollout["ports"] == [{"$patch": "replace"}, *manifest["ports"]]
    assert rollout["securityContext"] == manifest["securityContext"]
    assert manifest["securityContext"]["runAsNonRoot"] is True
    service = yaml.safe_load((_BASE / "service-frontend.yaml").read_text())
    assert service["spec"]["ports"][0]["targetPort"] == manifest["ports"][0]["name"]
    assert manifest["readinessProbe"]["httpGet"]["port"] == manifest["ports"][0]["name"]


def test_fonts_come_from_the_site() -> None:
    fonts = (_FRONTEND / "src/styles/fonts.css").read_text(encoding="utf-8")
    html = (_FRONTEND / "index.html").read_text(encoding="utf-8")
    assert "@fontsource/inter/400.css" in fonts
    assert "@fontsource/jetbrains-mono/400.css" in fonts
    for text in (fonts, html):
        hosts = {urlsplit(u).hostname for u in re.findall(r"https?://[^\s'\")]+", text)}
        assert hosts.isdisjoint({"fonts.googleapis.com", "fonts.gstatic.com"})
