r"""JSON write bodies with a NUL get 422 before they reach Postgres.

Found by Schemathesis against a real database: ``\u0000`` in a work session,
profile preset, rule pack, template or overlay failed in Postgres with HTTP
500 / 502 / 503. [Corpus: api] [Corpus: nfr] [Corpus: tests TC-F34-001]
"""

from __future__ import annotations

import asyncio
import json

import pytest
from fastapi.testclient import TestClient
from src.api import app
from src.api_text_guard import NUL_MESSAGE, NulTextGuardMiddleware, body_holds_nul, holds_nul
from starlette.types import Message, Receive, Scope, Send


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        ("a\x00b", True),
        ({"k": "v\x00"}, True),
        ({"k\x00": "v"}, True),
        ([1, ["x", {"y": "\x00"}]], True),
        ({"k": "v", "n": [1, 2.5, None, True]}, False),
        ("plain", False),
    ],
)
def test_holds_nul(value: object, expected: bool) -> None:
    assert holds_nul(value) is expected


def test_body_holds_nul_needs_valid_json_with_a_decoded_nul() -> None:
    assert body_holds_nul(b'{"tac": "A\\u0000B"}')
    assert not body_holds_nul(b'{"tac": "A B"}')
    assert not body_holds_nul(b'{"tac": "A\\u0000')  # invalid JSON is left to the route
    # An escaped backslash followed by "u0000" is plain text, not a NUL.
    assert not body_holds_nul(json.dumps({"tac": "\\u0000"}).encode())


def test_work_session_with_nul_answers_422_not_a_server_error() -> None:
    client = TestClient(app)
    response = client.post("/api/v1/work-sessions", json={"product": "metar", "manual_tac": "A\x00B"})
    assert response.status_code == 422
    assert response.json() == {"detail": NUL_MESSAGE}


def test_profile_preset_with_nul_key_answers_422() -> None:
    client = TestClient(app)
    response = client.post(
        "/api/v1/profiles/presets",
        content=b'{"slug": "a", "name": "b", "extra\\u0000": 1}',
        headers={"content-type": "application/json"},
    )
    assert response.status_code == 422


def test_reads_and_non_json_writes_pass_through() -> None:
    client = TestClient(app)
    assert client.get("/health").status_code == 200
    response = client.post("/api/v1/convert", data={"manual_text": "METAR A\x00B=", "product": "METAR"})
    assert response.status_code != 422 or response.json() != {"detail": NUL_MESSAGE}


async def _run(scope: Scope, messages: list[Message]) -> tuple[list[Message], list[bytes]]:
    """Call the middleware around an app that records the body it read."""
    seen: list[bytes] = []
    sent: list[Message] = []

    async def inner(_scope: Scope, receive: Receive, send: Send) -> None:
        message = await receive()
        seen.append(bytes(message.get("body", b"")))
        follow = await receive()
        seen.append(str(follow["type"]).encode())
        await send({"type": "http.response.start", "status": 204, "headers": []})

    queue = list(messages)

    async def receive() -> Message:
        return queue.pop(0)

    async def send(message: Message) -> None:
        sent.append(message)

    await NulTextGuardMiddleware(inner)(scope, receive, send)
    return sent, seen


def _scope(method: str = "POST", content_type: bytes = b"application/json") -> Scope:
    return {"type": "http", "method": method, "path": "/x", "headers": [(b"content-type", content_type)]}


def test_chunked_body_is_joined_and_replayed_once() -> None:
    sent, seen = asyncio.run(
        _run(
            _scope(),
            [
                {"type": "http.request", "body": b'{"a": ', "more_body": True},
                {"type": "http.request", "body": b'"b"}', "more_body": False},
                {"type": "http.disconnect"},
            ],
        )
    )
    assert seen == [b'{"a": "b"}', b"http.disconnect"]
    assert sent[0]["status"] == 204


def test_chunked_nul_body_is_rejected() -> None:
    sent, seen = asyncio.run(
        _run(
            _scope(),
            [
                {"type": "http.request", "body": b'{"a": "\\u00', "more_body": True},
                {"type": "http.request", "body": b'00"}', "more_body": False},
            ],
        )
    )
    assert seen == []
    assert sent[0]["status"] == 422


def test_client_gone_before_body_completes_stops_quietly() -> None:
    sent, seen = asyncio.run(_run(_scope(), [{"type": "http.disconnect"}]))
    assert (sent, seen) == ([], [])


@pytest.mark.parametrize(
    "scope",
    [
        _scope(method="GET"),
        _scope(content_type=b"text/plain"),
        {"type": "http", "method": "POST", "path": "/x", "headers": []},
        {"type": "lifespan"},
    ],
)
def test_other_requests_pass_through_unread(scope: Scope) -> None:
    sent, seen = asyncio.run(
        _run(scope, [{"type": "http.request", "body": b"\\u0000", "more_body": False}, {"type": "http.disconnect"}])
    )
    assert seen == [b"\\u0000", b"http.disconnect"]
    assert sent[0]["status"] == 204


@pytest.mark.parametrize(
    "url",
    ["/api/v1/profiles/library-assets?kind=%2B%C3%A2%00", "/health?x=%00", "/api/v1/stations%00"],
)
def test_url_with_nul_answers_422(url: str) -> None:
    """Schemathesis found ``kind=...%00`` reached Postgres and gave 503."""
    response = TestClient(app).get(url)
    assert response.status_code == 422
    assert response.json() == {"detail": NUL_MESSAGE}
