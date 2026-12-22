"""
F21 abuse controls - rate limits (slowapi) + max request body.

Env knobs (env-contract):
- ``RATE_LIMIT_PUBLIC_PER_MIN`` (default 60)
- ``RATE_LIMIT_DISSEMINATION_PER_MIN`` (default 10)
- ``RATE_LIMIT_MASS_INGEST_PER_MIN`` (default 10) - F33 / EV-042
- ``MAX_REQUEST_BODY_BYTES`` (default 2097152)
- ``MASS_INGEST_MAX_FILES`` / ``MASS_INGEST_MAX_FILE_BYTES`` / ``MASS_INGEST_MAX_TOTAL_BYTES``
"""

from __future__ import annotations

import hashlib
import logging
import os
from collections.abc import Callable
from typing import Any, cast

from fastapi import FastAPI
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from slowapi.util import get_remote_address
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, ExceptionHandler, Receive, Scope, Send

logger = logging.getLogger(__name__)

DEFAULT_PUBLIC_PER_MIN = 60
DEFAULT_DISSEMINATION_PER_MIN = 10
DEFAULT_MASS_INGEST_PER_MIN = 10
DEFAULT_API_KEY_ISSUE_PER_MIN = 5
DEFAULT_MAX_BODY_BYTES = 2_097_152
#: History import route and its larger body cap (same as ``MAX_IMPORT_BYTES``).
WORK_SESSION_IMPORT_PATH = "/api/v1/work-sessions/import"
WORK_SESSION_IMPORT_MAX_BYTES = 5 * 1024 * 1024
DEFAULT_MASS_INGEST_MAX_FILES = 200
DEFAULT_MASS_INGEST_MAX_FILE_BYTES = 5_242_880
DEFAULT_MASS_INGEST_MAX_TOTAL_BYTES = 52_428_800
MASS_INGEST_PATH_PREFIX = "/api/v1/ingest/mass"


def _positive_int(name: str, default: int) -> int:
    """
    Internal helper ``_positive_int``.

    Parameters
    ----------
    name : object
        Argument ``name``.
    default : object
        Argument ``default``.

    Returns
    -------
    object
        Return value.
    """
    raw = os.environ.get(name, "").strip()
    if not raw:
        return default
    try:
        value = int(raw)
    except ValueError:
        return default
    return value if value > 0 else default


def get_rate_limit_public_per_min() -> int:
    """
    Return public convert/lint/decode rate limit (requests/minute/IP).


    Returns
    -------
    object
        Return value.
    """
    return _positive_int("RATE_LIMIT_PUBLIC_PER_MIN", DEFAULT_PUBLIC_PER_MIN)


def get_rate_limit_dissemination_per_min() -> int:
    """
    Return dissemination preflight/send rate limit (requests/minute/IP).


    Returns
    -------
    object
        Return value.
    """
    return _positive_int("RATE_LIMIT_DISSEMINATION_PER_MIN", DEFAULT_DISSEMINATION_PER_MIN)


def get_rate_limit_mass_ingest_per_min() -> int:
    """
    Return mass-ingest rate limit (requests/minute/IP).


    Returns
    -------
    object
        Return value.
    """
    return _positive_int("RATE_LIMIT_MASS_INGEST_PER_MIN", DEFAULT_MASS_INGEST_PER_MIN)


def get_rate_limit_api_key_issue_per_min() -> int:
    """
    Return public API-key issue rate limit (requests/minute/IP).

    Returns
    -------
    int
        Limit.
    """
    return _positive_int(
        "RATE_LIMIT_API_KEY_ISSUE_PER_MIN",
        DEFAULT_API_KEY_ISSUE_PER_MIN,
    )


def rate_limit_key(request: Request) -> str:
    """
    Slowapi key: API key identity + client IP (NFR-007 / TP3).

    Parameters
    ----------
    request : Request
        Incoming request.

    Returns
    -------
    str
        Composite rate-limit bucket.
    """
    ip = get_remote_address(request)
    raw = (request.headers.get("x-api-key") or "").strip()
    if not raw:
        return f"anon:{ip}"
    # Do not store raw secrets in Redis keys; use a short digest.
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]
    return f"key:{digest}:{ip}"


def get_max_request_body_bytes() -> int:
    """
    Return max request Content-Length / body size in bytes.


    Returns
    -------
    object
        Return value.
    """
    return _positive_int("MAX_REQUEST_BODY_BYTES", DEFAULT_MAX_BODY_BYTES)


def get_mass_ingest_max_files() -> int:
    """
    Return max files per mass-ingest request.


    Returns
    -------
    object
        Return value.
    """
    return _positive_int("MASS_INGEST_MAX_FILES", DEFAULT_MASS_INGEST_MAX_FILES)


def get_mass_ingest_max_file_bytes() -> int:
    """
    Return max bytes per file in mass-ingest.


    Returns
    -------
    object
        Return value.
    """
    return _positive_int("MASS_INGEST_MAX_FILE_BYTES", DEFAULT_MASS_INGEST_MAX_FILE_BYTES)


def get_mass_ingest_max_total_bytes() -> int:
    """
    Return max total uncompressed bytes for mass-ingest (also mass-route body cap).


    Returns
    -------
    object
        Return value.
    """
    return _positive_int("MASS_INGEST_MAX_TOTAL_BYTES", DEFAULT_MASS_INGEST_MAX_TOTAL_BYTES)


def public_limit_string() -> str:
    """
    Slowapi limit string for public API routes.


    Returns
    -------
    object
        Return value.
    """
    return f"{get_rate_limit_public_per_min()}/minute"


def dissemination_limit_string() -> str:
    """
    Slowapi limit string for dissemination routes.


    Returns
    -------
    object
        Return value.
    """
    return f"{get_rate_limit_dissemination_per_min()}/minute"


def mass_ingest_limit_string() -> str:
    """
    Slowapi limit string for mass-ingest routes.


    Returns
    -------
    object
        Return value.
    """
    return f"{get_rate_limit_mass_ingest_per_min()}/minute"


_limiter: Limiter | None = None


def get_limiter() -> Limiter:
    """
    Return the process-wide Limiter (created once).


    Returns
    -------
    object
        Return value.
    """
    global _limiter
    if _limiter is None:
        _limiter = create_limiter()
    return _limiter


def create_limiter() -> Limiter:
    """
    Create a slowapi Limiter.

    When ``REDIS_URL`` is set (Upstash ``rediss://…``), uses that as the shared
    storage backend so multi-replica pods share counters (EV-052 amend).
    When unset, falls back to in-memory storage and logs a warning.

    Returns
    -------
    Limiter
        Shared limiter; attach to ``app.state.limiter``.
    """
    redis_url = os.environ.get("REDIS_URL", "").strip()
    kwargs: dict[str, Any] = {
        "key_func": rate_limit_key,
        "default_limits": [public_limit_string()],
        # Keep false: enabled mode requires every limited handler to inject Response.
        "headers_enabled": False,
    }
    if redis_url:
        kwargs["storage_uri"] = redis_url
    else:
        logger.warning(
            "REDIS_URL unset - slowapi using in-memory storage (not shared across replicas; set REDIS_URL for Upstash)"
        )
    return Limiter(**kwargs)


class MaxBodySizeMiddleware:
    """
    Reject oversized bodies; mass-ingest path uses ``MASS_INGEST_MAX_TOTAL_BYTES`` (D-S050-C1).

    Attributes
    ----------
    _ : object
        See implementation.
    """

    def __init__(
        self,
        app: ASGIApp,
        max_bytes: int | None = None,
        path_prefix: str = "/api/v1",
    ) -> None:
        """
        Internal helper ``__init__``.

        Parameters
        ----------
        app : object
            Argument ``app``.
        max_bytes : object
            Argument ``max_bytes``.
        path_prefix : object
            Argument ``path_prefix``.
        """
        self.app = app
        self.max_bytes = max_bytes if max_bytes is not None else get_max_request_body_bytes()
        self.path_prefix = path_prefix

    def _limit_for_path(self, path: str) -> int:
        """
        Internal helper ``_limit_for_path``.

        Parameters
        ----------
        path : object
            Argument ``path``.

        Returns
        -------
        object
            Return value.
        """
        if str(path).startswith(MASS_INGEST_PATH_PREFIX):
            return get_mass_ingest_max_total_bytes()
        if str(path) == WORK_SESSION_IMPORT_PATH:
            # History files up to 5 MB; the route enforces its own cap (FR-088).
            return max(self.max_bytes, WORK_SESSION_IMPORT_MAX_BYTES)
        return self.max_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        """
        Internal helper ``__call__``.

        Parameters
        ----------
        scope : object
            Argument ``scope``.
        receive : object
            Argument ``receive``.
        send : object
            Argument ``send``.
        """
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        path = scope.get("path", "")
        if not str(path).startswith(self.path_prefix):
            await self.app(scope, receive, send)
            return

        max_bytes = self._limit_for_path(str(path))
        headers = {key.decode("latin-1").lower(): value.decode("latin-1") for key, value in scope.get("headers", [])}
        content_length = headers.get("content-length")
        if content_length is not None:
            try:
                length = int(content_length)
            except ValueError:
                length = -1
            if length > max_bytes:
                response = JSONResponse(
                    status_code=413,
                    content={"detail": (f"Request body exceeds maximum of {max_bytes} bytes")},
                )
                await response(scope, receive, send)
                return

        await self.app(scope, receive, send)


def install_abuse_controls(app: FastAPI, limiter: Limiter | None = None) -> Limiter:
    """
    Attach slowapi default limits + body-size middleware to ``app``.

    Parameters
    ----------
    app : FastAPI
        Application instance.
    limiter : Limiter | None
        Optional pre-built limiter (tests); otherwise the process singleton.

    Returns
    -------
    Limiter
        The limiter stored on ``app.state.limiter``.
    """
    global _limiter
    lim = limiter or get_limiter()
    _limiter = lim
    app.state.limiter = lim
    app.add_exception_handler(
        RateLimitExceeded,
        cast(ExceptionHandler, _rate_limit_exceeded_handler),
    )
    app.add_middleware(SlowAPIMiddleware)
    app.add_middleware(MaxBodySizeMiddleware)
    return lim


def dissemination_limit(limiter: Limiter) -> Callable[..., Any]:
    """
    Decorator factory for stricter dissemination rate limits.


    Parameters
    ----------
    limiter : object
        Argument ``limiter``.

    Returns
    -------
    object
        Return value.
    """
    limiter_any = cast(Any, limiter)
    return cast(Callable[..., Any], limiter_any.limit(dissemination_limit_string()))


def mass_ingest_limit(limiter: Limiter) -> Callable[..., Any]:
    """
    Decorator factory for mass-ingest rate limits.


    Parameters
    ----------
    limiter : object
        Argument ``limiter``.

    Returns
    -------
    object
        Return value.
    """
    limiter_any = cast(Any, limiter)
    return cast(Callable[..., Any], limiter_any.limit(mass_ingest_limit_string()))


__all__ = [
    "MASS_INGEST_PATH_PREFIX",
    "MaxBodySizeMiddleware",
    "create_limiter",
    "dissemination_limit",
    "dissemination_limit_string",
    "get_limiter",
    "get_mass_ingest_max_file_bytes",
    "get_mass_ingest_max_files",
    "get_mass_ingest_max_total_bytes",
    "get_max_request_body_bytes",
    "get_rate_limit_dissemination_per_min",
    "get_rate_limit_mass_ingest_per_min",
    "get_rate_limit_public_per_min",
    "install_abuse_controls",
    "mass_ingest_limit",
    "mass_ingest_limit_string",
    "public_limit_string",
]
