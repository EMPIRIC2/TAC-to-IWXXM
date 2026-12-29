"""IWXXM version and schema metadata routes (EV-037 TD-3b)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter

router = APIRouter(prefix="/api/v1", tags=["Conversion"])


@router.get("/versions", summary="Supported IWXXM versions")
def get_supported_versions() -> object:
    """
    Get list of supported IWXXM versions.



    Returns
    -------
    object
        Return value.
    """
    try:
        from src.config.iwxxm_versions import DEFAULT_VERSION, DEPRECATED_VERSIONS, SUPPORTED_VERSIONS
    except ImportError:  # pragma: no cover - Docker/local import path mirror
        from config.iwxxm_versions import DEFAULT_VERSION, DEPRECATED_VERSIONS, SUPPORTED_VERSIONS

    versions_list: list[Any] = []
    for version, config in SUPPORTED_VERSIONS.items():
        versions_list.append(
            {
                "version": version,
                "name": config.get("name", ""),
                "status": config.get("status", ""),
                "release_date": config.get("release_date", ""),
                "wmo_amendment": config.get("wmo_amendment", 0),
            }
        )

    return {
        "default_version": DEFAULT_VERSION,
        "supported_versions": sorted(versions_list, key=lambda x: x["release_date"], reverse=True),
        "notes": {"2025-1": "Version 2025-1 does not exist; requests are auto-remapped to 2025-2"},
        "deprecated_versions": list(DEPRECATED_VERSIONS.keys()),
    }
