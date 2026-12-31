"""
F21 abuse controls - rate limits (slowapi) + max request body.

Env knobs (env-contract):
- ``RATE_LIMIT_PUBLIC_PER_MIN`` (default 120)
- ``RATE_LIMIT_SIGNED_IN_PER_MIN`` (default 1000)
- ``MAX_REQUEST_BODY_BYTES`` (default 2097152)
"""

from __future__ import annotations

import asyncio
import hashlib
import logging
import os
from collections.abc import Callable
from typing import Any, cast

from fastapi import FastAPI
from slowapi import Limiter
from slowapi import middleware as slowapi_middleware
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from slowapi.util import get_remote_address
from slowapi.wrappers import LimitGroup
from starlette.concurrency import run_in_threadpool
from starlette.middleware.base import RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import JSONResponse, Response
from starlette.types import ASGIApp, Receive, Scope, Send

from auth.jwks import JwtVerificationError, verify_access_token
from metar_shared.supabase_env import get_supabase_url
from src.api_errors import error_body, rate_limit_error

logger = logging.getLogger(__name__)
# slowapi has no full type annotations.
_slowapi = cast(Any, slowapi_middleware)

DEFAULT_PUBLIC_PER_MIN = 120
DEFAULT_SIGNED_IN_PER_MIN = 1000
DEFAULT_API_KEY_ISSUE_PER_MIN = 5
DEFAULT_MAX_BODY_BYTES = 2_097_152
#: History import route and its larger body cap (same as ``MAX_IMPORT_BYTES``).
WORK_SESSION_IMPORT_PATH = "/api/v1/work-sessions/import"
WORK_SESSION_IMPORT_MAX_BYTES = 5 * 1024 * 1024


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


def get_rate_limit_signed_in_per_min() -> int:
    """
    Return the rate limit of a signed-in user (requests/minute/path).

    Returns
    -------
    int
        Limit.
    """
    return _positive_int("RATE_LIMIT_SIGNED_IN_PER_MIN", DEFAULT_SIGNED_IN_PER_MIN)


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


def signed_in_user(request: Request) -> str | None:
    """
    Return the user id of a valid login token.

    A token that is missing, expired or not valid is not an error here: the
    request is then a guest request with the public limit. The answer is kept on the
    request. The first call can wait for the sign-in service, so it needs a thread.

    Parameters
    ----------
    request : Request
        Incoming request.

    Returns
    -------
    str | None
        User id, or ``None`` for a guest.
    """
    if not hasattr(request.state, "signed_in_user"):
        user = None
        scheme, _, token = request.headers.get("authorization", "").partition(" ")
        if scheme.lower() == "bearer":
            try:
                claims = verify_access_token(token.strip(), supabase_url=get_supabase_url() or None)
                user = str(claims["sub"]) or None
            except JwtVerificationError:
                pass
        request.state.signed_in_user = user
    return cast("str | None", request.state.signed_in_user)


def signed_in_key(request: Request) -> str:
    """
    Slowapi key of a signed-in user: the same count for every address and API key.

    Parameters
    ----------
    request : Request
        Incoming request.

    Returns
    -------
    str
        Rate-limit bucket.
    """
    # A valid token can hold text that UTF-8 cannot write.
    user = str(signed_in_user(request)).encode("utf-8", "backslashreplace")
    return f"user:{hashlib.sha256(user).hexdigest()[:16]}"


def _default_limit(limit: str, key: Callable[[Request], str], skip: Callable[[Request], bool]) -> LimitGroup:
    """
    Default limit that does not count the requests that ``skip`` selects.

    Parameters
    ----------
    limit : str
        Slowapi limit string.
    key : Callable[[Request], str]
        Rate-limit bucket of a request.
    skip : Callable[[Request], bool]
        Requests that have another limit.

    Returns
    -------
    LimitGroup
        Limit for the ``Limiter`` defaults.
    """
    return LimitGroup(limit, key, None, False, None, None, skip, 1, False)


def get_max_request_body_bytes() -> int:
    """
    Return max request Content-Length / body size in bytes.


    Returns
    -------
    object
        Return value.
    """
    return _positive_int("MAX_REQUEST_BODY_BYTES", DEFAULT_MAX_BODY_BYTES)


def public_limit_string() -> str:
    """
    Slowapi limit string for public API routes.


    Returns
    -------
    object
        Return value.
    """
    return f"{get_rate_limit_public_per_min()}/minute"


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
        # Keep false: enabled mode requires every limited handler to inject Response.
        "headers_enabled": False,
        # Every /api/ request is counted, so a Redis outage must not fail them all.
        "in_memory_fallback_enabled": True,
    }
    if redis_url:
        kwargs["storage_uri"] = redis_url
    else:
        logger.warning(
            "REDIS_URL unset - slowapi using in-memory storage (not shared across replicas; set REDIS_URL for Upstash)"
        )
    limiter = Limiter(**kwargs)
    # The constructor takes no condition for a default limit.
    cast(Any, limiter)._default_limits = [
        _default_limit(public_limit_string(), rate_limit_key, lambda request: bool(signed_in_user(request))),
        _default_limit(
            f"{get_rate_limit_signed_in_per_min()}/minute", signed_in_key, lambda request: not signed_in_user(request)
        ),
    ]
    return limiter


class PublicRateLimitMiddleware(SlowAPIMiddleware):
    """
    Apply the default limit to the routes that ``include_router`` adds.

    FastAPI keeps one object without an ``endpoint`` for each included router, so
    slowapi finds no handler for these routes and does not count the request. This
    class counts it by path. ``/health`` is not under ``/api/`` and has no limit.

    Parameters
    ----------
    app : ASGIApp
        Downstream application.
    """

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        """
        Refuse a request that is over the limit.

        Parameters
        ----------
        request : Request
            Incoming request.
        call_next : RequestResponseEndpoint
            Downstream.

        Returns
        -------
        Response
            Downstream answer or 429.
        """
        app = request.app
        if "authorization" in request.headers:
            # The check can download the sign-in keys (D-051): not on the event loop, and not
            # in the threads of the routes. The limits below use the kept answer.
            await asyncio.to_thread(signed_in_user, request)
        if request.url.path.startswith("/api/") and _slowapi._find_route_handler(app.routes, request.scope) is None:
            # In a thread: the Redis call blocks.
            refused, _ = await run_in_threadpool(_slowapi.sync_check_limits, app.state.limiter, request, None, app)
            if refused is not None:
                return refused
        return await super().dispatch(request, call_next)


class MaxBodySizeMiddleware:
    """
    Reject oversized bodies; the History import route has a larger cap (FR-088).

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
                    content=error_body(413, f"The request is larger than {max_bytes} bytes."),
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
        rate_limit_error,
    )
    app.add_middleware(PublicRateLimitMiddleware)
    app.add_middleware(MaxBodySizeMiddleware)
    return lim


__all__ = [
    "MaxBodySizeMiddleware",
    "PublicRateLimitMiddleware",
    "create_limiter",
    "get_limiter",
    "get_max_request_body_bytes",
    "get_rate_limit_public_per_min",
    "get_rate_limit_signed_in_per_min",
    "install_abuse_controls",
    "public_limit_string",
]
