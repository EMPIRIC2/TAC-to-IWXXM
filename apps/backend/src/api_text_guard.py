r"""Reject JSON request text that Postgres cannot store [Corpus: api] [Corpus: nfr].

Postgres ``text`` columns cannot hold a NUL character, and ``jsonb`` refuses
the ``\\u0000`` escape. A JSON body with one reached the database and failed
there with HTTP 500, 502 or 503 (found by the Schemathesis suite). This pure
ASGI middleware answers 422 first, for any request whose path or query string
holds a NUL, and for any JSON write request whose strings or keys hold one.
Other requests pass through unread.
"""

from __future__ import annotations

import json
from typing import Final, cast
from urllib.parse import unquote_to_bytes

from starlette.types import ASGIApp, Message, Receive, Scope, Send

from src.api_errors import error_body

WRITE_METHODS: Final[frozenset[str]] = frozenset({"POST", "PUT", "PATCH"})
NUL_MESSAGE: Final[str] = "Text cannot contain the NUL character (\\u0000)."


def _is_json(scope: Scope) -> bool:
    """Return ``True`` when the request declares a JSON body.

    Parameters
    ----------
    scope : Scope
        ASGI scope.

    Returns
    -------
    bool
        Whether ``Content-Type`` is JSON.
    """
    for name, value in scope.get("headers", []):
        if name.lower() == b"content-type":
            return b"json" in value.lower()
    return False


def url_holds_nul(scope: Scope) -> bool:
    """Return ``True`` when the decoded path or query string holds a NUL.

    Parameters
    ----------
    scope : Scope
        ASGI scope.

    Returns
    -------
    bool
        Whether ``%00`` (or a raw NUL) is in the URL.
    """
    query = bytes(scope.get("query_string", b""))
    return "\x00" in str(scope.get("path", "")) or b"\x00" in unquote_to_bytes(query)


def holds_nul(value: object) -> bool:
    r"""Return ``True`` when a decoded JSON value holds a NUL in any string or key.

    Parameters
    ----------
    value : object
        Decoded JSON.

    Returns
    -------
    bool
        Whether a NUL appears.

    Examples
    --------
    >>> holds_nul({"a": ["x\x00"]})
    True
    >>> holds_nul({"a": 1})
    False
    """
    stack: list[object] = [value]
    while stack:
        item = stack.pop()
        if isinstance(item, str):
            if "\x00" in item:
                return True
        elif isinstance(item, dict):
            mapping = cast("dict[object, object]", item)
            for key, child in mapping.items():
                if "\x00" in str(key):
                    return True
                stack.append(child)
        elif isinstance(item, list):
            stack.extend(cast("list[object]", item))
    return False


def body_holds_nul(body: bytes) -> bool:
    """Return ``True`` when a JSON body decodes to text with a NUL.

    Parameters
    ----------
    body : bytes
        Raw request body.

    Returns
    -------
    bool
        Whether the body is JSON with a NUL; invalid JSON is left to the route.
    """
    if b"\\u0000" not in body:
        return False
    try:
        decoded = json.loads(body)
    except ValueError:
        return False
    return holds_nul(decoded)


async def _send_nul_error(send: Send) -> None:
    """Send the JSON 422 response.

    Parameters
    ----------
    send : Send
        ASGI send.
    """
    body = json.dumps(error_body(422, NUL_MESSAGE, "invalid_input")).encode()
    headers = [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())]
    await send({"type": "http.response.start", "status": 422, "headers": headers})
    await send({"type": "http.response.body", "body": body})


class NulTextGuardMiddleware:
    """Answer 422 for URLs and JSON write bodies that hold a NUL character.

    Parameters
    ----------
    app : ASGIApp
        Wrapped application.

    Attributes
    ----------
    app : ASGIApp
        Wrapped application.
    """

    def __init__(self, app: ASGIApp) -> None:
        """Store the wrapped app.

        Parameters
        ----------
        app : ASGIApp
            Wrapped application.
        """
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        """Read a JSON write body, reject a NUL, then replay the body to the app.

        Parameters
        ----------
        scope : Scope
            ASGI scope.
        receive : Receive
            ASGI receive.
        send : Send
            ASGI send.
        """
        if scope["type"] == "http" and url_holds_nul(scope):
            await _send_nul_error(send)
            return
        if scope["type"] != "http" or scope.get("method") not in WRITE_METHODS or not _is_json(scope):
            await self.app(scope, receive, send)
            return
        chunks: list[bytes] = []
        more = True
        while more:
            message = await receive()
            if message["type"] != "http.request":
                return  # client went away before the body was complete
            chunks.append(bytes(message.get("body", b"")))
            more = bool(message.get("more_body", False))
        body = b"".join(chunks)
        if body_holds_nul(body):
            await _send_nul_error(send)
            return
        await self.app(scope, _replay(body, receive), send)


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


__all__ = ["NUL_MESSAGE", "NulTextGuardMiddleware", "body_holds_nul", "holds_nul"]
