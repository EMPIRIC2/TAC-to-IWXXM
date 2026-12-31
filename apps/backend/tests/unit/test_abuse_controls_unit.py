"""T3.1 - rate-limit (429) and max-body (413) unit tests."""

from __future__ import annotations

import pytest
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from utilities.abuse_controls import (
    MaxBodySizeMiddleware,
    create_limiter,
    get_max_request_body_bytes,
    get_rate_limit_public_per_min,
    get_rate_limit_signed_in_per_min,
    install_abuse_controls,
)


def test_env_defaults(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("RATE_LIMIT_PUBLIC_PER_MIN", raising=False)
    monkeypatch.delenv("RATE_LIMIT_SIGNED_IN_PER_MIN", raising=False)
    monkeypatch.delenv("MAX_REQUEST_BODY_BYTES", raising=False)
    assert get_rate_limit_public_per_min() == 120
    assert get_rate_limit_signed_in_per_min() == 1000
    assert get_max_request_body_bytes() == 2_097_152


def test_env_overrides(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("RATE_LIMIT_PUBLIC_PER_MIN", "5")
    monkeypatch.setenv("RATE_LIMIT_SIGNED_IN_PER_MIN", "50")
    monkeypatch.setenv("MAX_REQUEST_BODY_BYTES", "1024")
    assert get_rate_limit_public_per_min() == 5
    assert get_rate_limit_signed_in_per_min() == 50
    assert get_max_request_body_bytes() == 1024


def test_max_body_middleware_returns_413(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("MAX_REQUEST_BODY_BYTES", "100")
    app = FastAPI()
    app.add_middleware(MaxBodySizeMiddleware, max_bytes=100)

    @app.post("/api/v1/echo")
    async def echo() -> dict[str, str]:
        return {"ok": "true"}

    client = TestClient(app)
    response = client.post(
        "/api/v1/echo",
        content=b"x" * 101,
        headers={"content-length": "101"},
    )
    assert response.status_code == 413
    assert response.json()["message"] == "The request is larger than 100 bytes."


def test_public_rate_limit_returns_429(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("RATE_LIMIT_PUBLIC_PER_MIN", "2")
    app = FastAPI()
    limiter = create_limiter()
    install_abuse_controls(app, limiter=limiter)

    @app.get("/api/v1/ping")
    @limiter.limit("2/minute")
    async def ping(request: Request) -> dict[str, str]:
        return {"ok": "true"}

    client = TestClient(app)
    assert client.get("/api/v1/ping").status_code == 200
    assert client.get("/api/v1/ping").status_code == 200
    limited = client.get("/api/v1/ping")
    assert limited.status_code == 429
