"""Unit tests for helper functions in src.api."""

from __future__ import annotations

from types import SimpleNamespace

import pytest
from src import api as api_module
from src import api_cors
from src.utilities.tac_input import manual_entries_with_offsets
from starlette.responses import Response


def test_get_cors_origins_from_env_with_relaxation_and_loopback(monkeypatch):
    monkeypatch.setenv("ENABLE_DEV_CORS_RELAXATION", "true")
    monkeypatch.setenv("METAR_CONFIG_ENV", "local")
    monkeypatch.delenv("METAR_CORS_ORIGINS", raising=False)

    origins = api_cors.get_cors_origins()

    assert "http://localhost:18000" in origins
    assert "http://127.0.0.1:18000" in origins
    assert "http://localhost:5173" in origins
    assert "http://127.0.0.1:5173" in origins


def test_get_cors_origins_deprecated_env_fallback(monkeypatch):
    monkeypatch.setenv("METAR_CONFIG_ENV", "missing-profile")
    monkeypatch.setenv("METAR_CORS_ORIGINS", "https://example.test")

    with pytest.warns(DeprecationWarning, match="METAR_CORS_ORIGINS"):
        origins = api_cors.get_cors_origins()

    assert "https://example.test" in origins


def test_get_cors_origins_defaults(monkeypatch):
    monkeypatch.delenv("ENABLE_DEV_CORS_RELAXATION", raising=False)
    monkeypatch.delenv("METAR_CORS_ORIGINS", raising=False)
    monkeypatch.setenv("METAR_CONFIG_ENV", "local")

    origins = api_cors.get_cors_origins()

    assert "http://localhost:18000" in origins
    assert "http://127.0.0.1:18000" in origins


def test_get_cors_allowed_headers_relaxed_and_default(monkeypatch):
    monkeypatch.setenv("ENABLE_DEV_CORS_RELAXATION", "true")
    assert api_cors.get_cors_allowed_headers() == ["*"]

    monkeypatch.setenv("ENABLE_DEV_CORS_RELAXATION", "false")
    assert api_cors.get_cors_allowed_headers() == [
        "Authorization",
        "Content-Type",
        "X-API-Key",
    ]


def test_manual_entries_keep_the_offset_of_each_report():
    entries = manual_entries_with_offsets("\nMETAR KJFK\n\nSPECI KLAX\n")
    assert entries == [("METAR KJFK", 1), ("SPECI KLAX", len("\nMETAR KJFK\n\n"))]

    vaa = "VA ADVISORY\nDTG: 20240923/0130Z\nVAAC: TOKYO\n"
    assert manual_entries_with_offsets("\n" + vaa, product="VAA") == [(vaa.strip(), 1)]


def test_custom_openapi_has_no_bearer_auth_and_caches():
    original = api_module.app.openapi_schema
    try:
        api_module.app.openapi_schema = None
        schema = api_module.custom_openapi()
        schemes = schema.get("components", {}).get("securitySchemes")
        assert not schemes

        # Cached branch should return same object without regenerating.
        cached = api_module.custom_openapi()
        assert cached is schema
    finally:
        api_module.app.openapi_schema = original


@pytest.mark.asyncio
async def test_add_translation_centre_headers_sets_known_headers(monkeypatch):
    monkeypatch.setattr(
        api_module,
        "get_translation_centre_info",
        lambda: {
            "translationCentreDesignator": "NOAA-MDL",
            "translationCentreName": "NOAA Test Centre",
            "icaoLocationIndicator": "KWBC",
        },
    )

    async def _next(_request):
        return Response("ok")

    response = await api_module.add_translation_centre_headers(object(), _next)
    assert response.headers["X-Translation-Centre"] == "NOAA-MDL"
    assert response.headers["X-Translation-Centre-Name"] == "NOAA Test Centre"
    assert response.headers["X-ICAO-Location-Indicator"] == "KWBC"


@pytest.mark.asyncio
async def test_add_translation_centre_headers_tolerates_config_exception(monkeypatch):
    monkeypatch.setattr(
        api_module, "get_translation_centre_info", lambda: (_ for _ in ()).throw(RuntimeError("no config"))
    )

    async def _next(_request):
        return Response("ok")

    response = await api_module.add_translation_centre_headers(object(), _next)
    assert response.status_code == 200
