"""Repro/guards for EV-staging-adv-load-e2e findings (F-ADV-LOAD-01/02/03)."""

from __future__ import annotations

import sys
from pathlib import Path

import yaml

REPO_ROOT = Path(__file__).resolve().parents[3]
BACKEND_ROOT = REPO_ROOT / "apps" / "backend"
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))


def test_f_adv_load_02_locustfile_exports_user_classes() -> None:
    """Locust entrypoint must import HttpUser classes (F-ADV-LOAD-02)."""
    locustfile = REPO_ROOT / "apps/backend/tests/load/locustfile.py"
    text = locustfile.read_text(encoding="utf-8")
    assert "from tests.load.scenarios import" in text
    assert "PublicApiUser" in text
    assert "ConversionApiUser" in text


def test_f_adv_load_01_staging_api_replicas_and_ingress_timeouts() -> None:
    """Staging API should run ≥2 replicas with longer ingress timeouts (F-ADV-LOAD-01)."""
    resources = yaml.safe_load_all(
        (
            REPO_ROOT / "config/deploy/doks/overlays/staging/patch-resources.yaml"
        ).read_text(encoding="utf-8")
    )
    api_patch = next(
        doc
        for doc in resources
        if doc and doc.get("metadata", {}).get("name") == "metar-api"
    )
    assert api_patch["spec"]["replicas"] >= 2

    ingress = yaml.safe_load(
        (
            REPO_ROOT / "config/deploy/doks/overlays/staging/patch-ingress-api.yaml"
        ).read_text(encoding="utf-8")
    )
    annotations = ingress["metadata"]["annotations"]
    assert int(annotations["nginx.ingress.kubernetes.io/proxy-read-timeout"]) >= 120
    assert int(annotations["nginx.ingress.kubernetes.io/proxy-send-timeout"]) >= 120
    assert annotations["kubernetes.io/ingress.class"] == "nginx"
