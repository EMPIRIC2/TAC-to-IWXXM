"""Body size limit for the Beta page write APIs [Corpus: api] [Corpus: tech-spec TR-13..TR-16].

A pure ASGI middleware. For paths under the Beta write prefixes it rejects a
declared ``Content-Length`` over the limit with 413 before reading, and it
reads a streamed body chunk by chunk and stops with 413 as soon as the total
passes the limit. Accepted bodies (at most 64 KB) are replayed to the app.
Routes keep their own smaller limits.
"""

from __future__ import annotations

import json
from typing import Final

from starlette.types import ASGIApp, Message, Receive, Scope, Send

MAX_BODY_BYTES: Final[int] = 64 * 1024
LIMITED_PREFIXES: Final[tuple[str, ...]] = (
    "/api/v1/dissemination",
    "/api/v1/wis2-setup",
    "/api/v1/station-health/schedules",
    "/api/v1/station-health/incidents",
)


def is_limited(path: str) -> bool:
    """Return ``True`` when ``path`` is under a limited prefix.

    Parameters
    ----------
    path : str
        Request path.

    Returns
    -------
    bool
        Whether the limit applies.
    """
    return any(path == prefix or path.startswith(prefix + "/") for prefix in LIMITED_PREFIXES)


def _declared_length(scope: Scope) -> int | None:
    """Return the declared ``Content-Length``, or ``None``.

    Parameters
    ----------
    scope : Scope
        ASGI scope.

    Returns
    -------
    int | None
        Declared length when the header holds digits.
    """
    for name, value in scope.get("headers", []):
        if name.lower() == b"content-length" and value.isdigit():
            return int(value)
    return None


async def send_too_large(send: Send, max_bytes: int) -> None:
    """Send a JSON 413 response.

    Parameters
    ----------
    send : Send
        ASGI send.
    max_bytes : int
        The limit, for the message.
    """
    body = json.dumps({"detail": f"The request is larger than {max_bytes // 1024} KB."}).encode()
    headers = [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())]
    await send({"type": "http.response.start", "status": 413, "headers": headers})
    await send({"type": "http.response.body", "body": body})


class BodyLimitMiddleware:
    """Reject request bodies over ``max_bytes`` on the Beta write paths.

    Parameters
    ----------
    app : ASGIApp
        Wrapped application.
    max_bytes : int
        Largest accepted body.

    Attributes
    ----------
    app : ASGIApp
        Wrapped application.
    max_bytes : int
        Largest accepted body.
    """

    def __init__(self, app: ASGIApp, max_bytes: int = MAX_BODY_BYTES) -> None:
        """Store the wrapped app and the limit.

        Parameters
        ----------
        app : ASGIApp
            Wrapped application.
        max_bytes : int
            Largest accepted body.
        """
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        """Check the body size, then call the app with the buffered body.

        Parameters
        ----------
        scope : Scope
            ASGI scope.
        receive : Receive
            ASGI receive.
        send : Send
            ASGI send.
        """
        if scope["type"] != "http" or not is_limited(str(scope.get("path", ""))):
            await self.app(scope, receive, send)
            return
        declared = _declared_length(scope)
        if declared is not None and declared > self.max_bytes:
            await send_too_large(send, self.max_bytes)
            return
        chunks: list[bytes] = []
        total = 0
        more = True
        while more:
            message = await receive()
            if message["type"] != "http.request":
                return  # client went away before the body was complete
            chunk = bytes(message.get("body", b""))
            total += len(chunk)
            if total > self.max_bytes:
                await send_too_large(send, self.max_bytes)
                return
            chunks.append(chunk)
            more = bool(message.get("more_body", False))
        await self.app(scope, _replay(b"".join(chunks), receive), send)


def _replay(body: bytes, receive: Receive) -> Receive:
    """Return a receive that yields ``body`` once, then defers to ``receive``.

    Parameters
    ----------
    body : bytes
        Buffered body.
    receive : Receive
        Original receive (for disconnect messages).

    Returns
    -------
    Receive
        Replaying receive.
    """
    sent = [False]

    async def _receive() -> Message:
        """Yield the buffered body first.

        Returns
        -------
        Message
            ASGI message.
        """
        if sent[0]:
            return await receive()
        sent[0] = True
        return {"type": "http.request", "body": body, "more_body": False}

    return _receive


__all__ = ["LIMITED_PREFIXES", "MAX_BODY_BYTES", "BodyLimitMiddleware", "is_limited", "send_too_large"]
