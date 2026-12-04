"""BUG-2026-12-04 — Prod Live map empty when CD skips map-translator.

HF-live-map-still-broken: staging had places; prod GET /api/v1/live-map returned
``places: []`` because ``doks_rollout_images.sh`` only scaled
``metar-map-translator`` when the namespace contained ``staging``.

[Corpus: product §F37] [Corpus: ops] [Corpus: tests]
"""

from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
SCRIPT = ROOT / "scripts" / "deploy" / "doks_rollout_images.sh"
PROD_CFG = (
    ROOT
    / "config"
    / "deploy"
    / "doks"
    / "overlays"
    / "prod"
    / "patch-configmap-api.yaml"
)
PROD_RES = (
    ROOT / "config" / "deploy" / "doks" / "overlays" / "prod" / "patch-resources.yaml"
)
PROD_KUST = (
    ROOT / "config" / "deploy" / "doks" / "overlays" / "prod" / "kustomization.yaml"
)


def test_rollout_enables_map_translator_for_all_namespaces() -> None:
    text = SCRIPT.read_text(encoding="utf-8")
    assert "metar-map-translator" in text
    assert "LIVE_MAP_REFRESH=0" in text
    assert "LIVE_MAP_REFRESH=1" in text  # fallback when Deployment missing
    assert "LIVE_MAP_CACHE_URL" in text
    # Must not gate translator bring-up on staging-only namespace match.
    assert 'if [[ "${NS}" == *staging* ]]' not in text
    # Must not kubectl-apply Deployment YAML (prod SA has no create).
    assert "deployment-map-translator.yaml" not in text
    assert '"replicas":1' in text
    assert "deployments/scale" not in text
    assert "rollout status" in text


def test_prod_overlay_disables_api_refresh_and_scales_translator() -> None:
    cfg = PROD_CFG.read_text(encoding="utf-8")
    assert 'LIVE_MAP_REFRESH: "0"' in cfg
    res = PROD_RES.read_text(encoding="utf-8")
    assert "metar-map-translator" in res
    assert "replicas: 1" in res
    kust = PROD_KUST.read_text(encoding="utf-8")
    assert "patch-resources.yaml" in kust
