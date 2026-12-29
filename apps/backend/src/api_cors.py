"""CORS origins and headers of the API."""

from __future__ import annotations

import os
from typing import Any


def is_dev_cors_relaxation_enabled() -> bool:
    """
    Enable relaxed CORS behavior for local debugging when explicitly requested.


    Returns
    -------
    object
        Return value.
    """
    return os.getenv("ENABLE_DEV_CORS_RELAXATION", "").lower() in (
        "true",
        "1",
        "yes",
        "on",
    )


def add_origin_if_missing(origins: list[str], origin: str) -> list[str]:
    """
    Append origin if not present.


    Parameters
    ----------
    origins : object
        Argument ``origins``.
    origin : object
        Argument ``origin``.

    Returns
    -------
    object
        Return value.
    """
    if origin and origin not in origins:
        origins.append(origin)
    return origins


def add_loopback_origin_variants(origins: list[Any]) -> list[Any]:
    """
    Ensure localhost and 127.0.0.1 variants are both allowed for local dev.


    Parameters
    ----------
    origins : object
        Argument ``origins``.

    Returns
    -------
    object
        Return value.
    """
    expanded_origins = list(origins)
    for origin in origins:
        if "localhost" in origin:
            loopback_variant = origin.replace("localhost", "127.0.0.1")
            add_origin_if_missing(expanded_origins, loopback_variant)
        if "127.0.0.1" in origin:
            localhost_variant = origin.replace("127.0.0.1", "localhost")
            add_origin_if_missing(expanded_origins, localhost_variant)
    return expanded_origins


def get_cors_origins() -> list[Any]:
    """
    Get allowed CORS origins from config with deprecated env fallbacks.


    Returns
    -------
    object
        Return value.
    """
    import warnings

    from metar_shared import METAR_CORS_ORIGINS_ENV, parse_comma_separated_origins
    from metar_shared.config_loader import get_cors_origins_from_config, get_frontend_url_from_config

    relaxed_cors = is_dev_cors_relaxation_enabled()
    origins = get_cors_origins_from_config()

    allowed_origins_env = os.getenv(METAR_CORS_ORIGINS_ENV, "").strip()
    if allowed_origins_env:
        env_origins = list(parse_comma_separated_origins(allowed_origins_env))
        if origins:
            warnings.warn(
                f"{METAR_CORS_ORIGINS_ENV} supplements config.*.api.corsOrigins (deprecated env)",
                DeprecationWarning,
                stacklevel=2,
            )
            for origin in env_origins:
                add_origin_if_missing(origins, origin)
        else:
            warnings.warn(
                f"{METAR_CORS_ORIGINS_ENV} is deprecated; use config.*.api.corsOrigins",
                DeprecationWarning,
                stacklevel=2,
            )
            origins = env_origins

    if not origins:
        frontend_url = os.getenv("FRONTEND_URL", "").strip() or get_frontend_url_from_config()
        if not frontend_url:
            frontend_url = "http://localhost:18000"
        origins = [frontend_url, "http://localhost:3000"]

    if relaxed_cors:
        add_origin_if_missing(origins, "http://localhost:5173")
        add_origin_if_missing(origins, "http://localhost:18000")
    return add_loopback_origin_variants(origins)


def get_cors_allowed_headers() -> list[Any]:
    """
    Get allowed CORS request headers.


    Returns
    -------
    object
        Return value.
    """
    if is_dev_cors_relaxation_enabled():
        return ["*"]
    return ["Authorization", "Content-Type", "X-API-Key"]
