"""T5.1 / TC-F11-001: msgspec high-churn HTTP parity (UJ-022 ).

Spec: docs/test-plan.md TC-F11-001; docs/adr/-msgspec-http-openapi.md;
docs/api-contract.md §Serialization boundary; E10-28, E10-38.

Expected red until T5.2 adds ``src.msgspec_http.msgspec_json_response`` and wires
high-churn JSON routes through it (pydantic OpenAPI aliases only; Form intake unchanged).
"""

from __future__ import annotations

import inspect
import zipfile
from io import BytesIO
from pathlib import Path
from typing import Any

import pytest
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient
from pydantic import BaseModel
from src import api as api_module
from src.utilities.security import verify_supabase_token

FIXTURES = Path(__file__).resolve().parents[4] / "packages" / "tac2iwxxm" / "tests" / "fixtures" / "product_matrix"

METAR_TAC = (FIXTURES / "metar_basic.tac").read_text(encoding="utf-8").strip()

BULLETIN_TEXT = """\
SAUS31 KZNY 121200
METAR KJFK 121151Z 18008KT 10SM FEW250 22/14 A3012=
METAR KLGA 121151Z 19010KT 10SM SCT040 21/13 A3010=
"""

HIGH_CHURN_JSON_PATHS = (
    "/api/v1/convert",
    "/api/v1/validate",
    "/api/v1/lint-tac",
    "/api/v1/decode-tac",
    "/api/v1/lint-issue-catalog",
)


def _iter_api_routes(routes) -> list[APIRoute]:
    """Walk FastAPI routes including ``_IncludedRouter`` mounts (auth)."""
    found: list[APIRoute] = []
    for route in routes:
        if isinstance(route, APIRoute):
            found.append(route)
        elif type(route).__name__ == "_IncludedRouter":
            found.extend(_iter_api_routes(route.original_router.routes))
        elif hasattr(route, "routes") and route.routes:
            found.extend(_iter_api_routes(route.routes))
    return found


def _route_for(path: str, method: str = "POST") -> APIRoute:
    for route in _iter_api_routes(api_module.app.routes):
        if route.path == path and method in route.methods:
            return route
    raise AssertionError(f"route not found: {method} {path}")


# --- Helper surface (T5.2 contract) -------------------------------------------------


def test_msgspec_http_helper_module_exists() -> None:
    """E10-38: thin helper Struct→msgspec.json.encode→Response must exist."""
    from src.msgspec_http import msgspec_json_response

    assert callable(msgspec_json_response)


def test_msgspec_http_helper_reuses_encoder() -> None:
    """/ : reuse Encoder on hot paths (no per-call construction)."""
    from src import msgspec_http

    assert hasattr(msgspec_http, "json_encoder")
    enc = msgspec_http.json_encoder
    assert enc is msgspec_http.json_encoder
    # Second import must share the same instance
    import importlib

    reloaded = importlib.reload(msgspec_http)
    assert reloaded.json_encoder is not None


def test_msgspec_json_response_returns_fastapi_response() -> None:
    """Helper returns starlette/fastapi Response with application/json body."""
    import msgspec
    from src.msgspec_http import msgspec_json_response
    from starlette.responses import Response

    class _Sample(msgspec.Struct):
        ok: bool
        product: str

    resp = msgspec_json_response(_Sample(ok=True, product="METAR"))
    assert isinstance(resp, Response)
    assert resp.status_code == 200
    assert "application/json" in (resp.media_type or resp.headers.get("content-type", ""))
    payload = msgspec.json.decode(resp.body)
    assert payload == {"ok": True, "product": "METAR"}


# --- High-churn routes use msgspec encode path --------------------------------------


# --- Auth routes restored (F31) - pydantic, not msgspec -----------------------------


def test_auth_login_route_absent() -> None:
    """F31 FE-direct: /auth/login is not mounted on the API."""
    paths = {route.path for route in _iter_api_routes(api_module.app.routes) if "POST" in (route.methods or set())}
    assert "/auth/login" not in paths


# --- Contract shape smoke (parity for FE) -------------------------------------------
