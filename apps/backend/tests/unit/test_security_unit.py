"""Unit tests for JWT gate helpers (F31 / JWKS-only)."""

from __future__ import annotations

import asyncio
import time
from unittest.mock import patch

import pytest
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from src.utilities import security as sec

from auth.jwks import JwtVerificationError


@pytest.mark.unit
def test_disable_auth_constant_is_false() -> None:
    """DISABLE_AUTH must stay False - work-sessions always require JWT."""
    assert sec.DISABLE_AUTH is False


@pytest.mark.unit
@pytest.mark.asyncio
async def test_verify_supabase_token_requires_auth_env(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_JWKS_URL", raising=False)
    monkeypatch.setattr(sec, "get_supabase_url", lambda: "")
    with pytest.raises(HTTPException) as exc:
        await sec.verify_supabase_token(HTTPAuthorizationCredentials(scheme="Bearer", credentials="tok"))
    assert exc.value.status_code == 503


@pytest.mark.unit
@pytest.mark.asyncio
async def test_verify_supabase_token_rejects_bad_jwt(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    with (
        patch.object(
            sec,
            "verify_access_token",
            side_effect=JwtVerificationError("bad"),
        ),
        pytest.raises(HTTPException) as exc,
    ):
        await sec.verify_supabase_token(HTTPAuthorizationCredentials(scheme="Bearer", credentials="tok"))
    assert exc.value.status_code == 401


@pytest.mark.unit
@pytest.mark.asyncio
async def test_verify_supabase_token_requires_sub(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("SUPABASE_JWKS_URL", "https://example.supabase.co/jwks")
    with patch.object(sec, "verify_access_token", return_value={"aud": "x"}), pytest.raises(HTTPException) as exc:
        await sec.verify_supabase_token(HTTPAuthorizationCredentials(scheme="Bearer", credentials="tok"))
    assert exc.value.status_code == 401


@pytest.mark.unit
@pytest.mark.asyncio
async def test_verify_supabase_token_happy(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    with patch.object(sec, "verify_access_token", return_value={"sub": "u1"}):
        claims = await sec.verify_supabase_token(HTTPAuthorizationCredentials(scheme="Bearer", credentials="tok"))
    assert claims["sub"] == "u1"


async def test_verify_optional_absent() -> None:
    assert await sec.verify_optional_supabase_token(None) is None


@pytest.mark.unit
@pytest.mark.asyncio
async def test_verify_optional_present(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    with patch.object(sec, "verify_access_token", return_value={"sub": "u1"}):
        claims = await sec.verify_optional_supabase_token(
            HTTPAuthorizationCredentials(scheme="Bearer", credentials="tok")
        )
    assert claims is not None
    assert claims["sub"] == "u1"


@pytest.mark.unit
@pytest.mark.asyncio
async def test_verify_optional_invalid_returns_none(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    with patch.object(
        sec,
        "verify_access_token",
        side_effect=JwtVerificationError("bad"),
    ):
        claims = await sec.verify_optional_supabase_token(
            HTTPAuthorizationCredentials(scheme="Bearer", credentials="tok")
        )
    assert claims is None


@pytest.mark.unit
@pytest.mark.asyncio
async def test_fetch_jwks_removed() -> None:
    with pytest.raises(NotImplementedError, match="auth"):
        await sec.fetch_jwks()


@pytest.mark.parametrize("name", ["verify_supabase_token", "verify_optional_supabase_token"])
def test_tc_speed_007_other_requests_go_on_while_the_sign_in_keys_download(name: str) -> None:
    """A slow answer of the sign-in service must not stop the requests of other people."""

    async def run() -> bool:
        other_request = asyncio.Event()

        def slow_download(*_args: object, **_kwargs: object) -> dict[str, str]:
            # The event is set only when the event loop is free during the download.
            deadline = time.monotonic() + 2
            while not other_request.is_set() and time.monotonic() < deadline:
                time.sleep(0.01)
            return {"sub": "u1", "went_on": str(other_request.is_set())}

        credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials="t")
        with (
            patch.object(sec, "get_supabase_url", return_value="https://auth.example.test"),
            patch.object(sec, "verify_access_token", slow_download),
        ):
            check = asyncio.create_task(getattr(sec, name)(credentials))
            await asyncio.sleep(0)
            other_request.set()
            claims = await check
        return claims["went_on"] == "True"

    assert asyncio.run(run())
