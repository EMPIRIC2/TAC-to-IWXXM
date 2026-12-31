"""The public rate limit on the real app, whose routes come from ``include_router``.

[Corpus: nfr NFR-007] [Corpus: env RATE_LIMIT_PUBLIC_PER_MIN RATE_LIMIT_SIGNED_IN_PER_MIN] [Corpus: api §Errors]
"""

from __future__ import annotations

import asyncio
import json
import time
from collections.abc import Iterator

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from jwt.algorithms import ECAlgorithm
from src.api import app
from src.utilities import abuse_controls
from src.utilities.abuse_controls import get_rate_limit_public_per_min, get_rate_limit_signed_in_per_min
from src.utilities.security import verify_supabase_token

from auth import jwks

PUBLIC_ROUTES = ("/api/v1/convert", "/api/v1/lint-tac", "/api/v1/decode-tac", "/api/v1/validate")
SIGNING_KEY = ec.generate_private_key(ec.SECP256R1())
OTHER_KEY = ec.generate_private_key(ec.SECP256R1())


def _statuses(
    client: TestClient, method: str, path: str, count: int, key: str = "one", authorization: str | None = None
) -> list[int]:
    """Send ``count`` requests. A body that is refused still counts."""
    headers = {"X-API-Key": key} | ({"Authorization": authorization} if authorization else {})
    return [client.request(method, path, headers=headers).status_code for _ in range(count)]


def _bearer(user: str, *, signed_by: ec.EllipticCurvePrivateKey = SIGNING_KEY, valid_for: int = 600) -> str:
    """Authorization header with a real signed token."""
    claims = {"sub": user, "exp": int(time.time()) + valid_for}
    return "Bearer " + jwt.encode(claims, signed_by, algorithm="ES256", headers={"kid": "k1"})


@pytest.fixture
def login_keys(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    """Give the app the public half of ``SIGNING_KEY``, as the login service does."""
    public = json.loads(ECAlgorithm.to_jwk(SIGNING_KEY.public_key())) | {"kid": "k1", "alg": "ES256"}
    url = "https://login.example.test/jwks"
    monkeypatch.setenv("SUPABASE_JWKS_URL", url)
    monkeypatch.setattr(
        jwks.httpx,
        "get",
        lambda *_a, **_k: httpx.Response(200, json={"keys": [public]}, request=httpx.Request("GET", url)),
    )
    jwks.clear_jwks_client_cache()
    yield
    jwks.clear_jwks_client_cache()


@pytest.mark.parametrize("path", PUBLIC_ROUTES)
def test_public_route_answers_429_past_the_limit(path: str) -> None:
    client = TestClient(app)
    limit = get_rate_limit_public_per_min()

    assert 429 not in _statuses(client, "POST", path, limit)

    refused = client.post(path, headers={"X-API-Key": "one"})
    assert refused.status_code == 429
    assert refused.json() == {
        "code": "too_many_requests",
        "message": f"Too many requests. The limit is {limit} per 1 minute.",
        "hint": "Wait a minute, then try again.",
    }


def test_each_route_and_each_key_has_its_own_count() -> None:
    client = TestClient(app)
    limit = get_rate_limit_public_per_min()

    assert _statuses(client, "POST", PUBLIC_ROUTES[0], limit + 1)[-1] == 429
    assert _statuses(client, "POST", PUBLIC_ROUTES[1], 1) != [429]
    assert _statuses(client, "POST", PUBLIC_ROUTES[0], 1, key="two") != [429]


def test_health_is_never_limited() -> None:
    client = TestClient(app)

    assert 429 not in _statuses(client, "GET", "/health", get_rate_limit_public_per_min() + 5)


@pytest.mark.parametrize(
    ("method", "path", "limit"),
    [
        ("DELETE", "/api/v1/account", 10),
        ("POST", "/api/v1/api-keys", 5),
        ("DELETE", "/api/v1/api-keys/00000000-0000-0000-0000-000000000000", 30),
    ],
)
def test_stricter_route_limits_stay(monkeypatch: pytest.MonkeyPatch, method: str, path: str, limit: int) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setitem(app.dependency_overrides, verify_supabase_token, lambda: {"sub": "user"})
    client = TestClient(app)

    statuses = _statuses(client, method, path, limit + 1)

    assert 429 not in statuses[:limit]
    assert statuses[limit] == 429


@pytest.mark.usefixtures("login_keys")
def test_signed_in_user_has_the_higher_limit() -> None:
    client = TestClient(app)
    limit = get_rate_limit_signed_in_per_min()
    path = PUBLIC_ROUTES[0]
    assert limit > get_rate_limit_public_per_min()

    assert 429 not in _statuses(client, "POST", path, limit, authorization=_bearer("ann"))

    refused = client.post(path, headers={"X-API-Key": "one", "Authorization": _bearer("ann")})
    assert refused.status_code == 429
    assert refused.json()["message"] == f"Too many requests. The limit is {limit} per 1 minute."
    # Another user and a guest with the same key and address have their own counts.
    assert _statuses(client, "POST", path, 1, authorization=_bearer("bob")) != [429]
    assert _statuses(client, "POST", path, 1) != [429]


@pytest.mark.usefixtures("login_keys")
@pytest.mark.parametrize(
    "authorization",
    [
        pytest.param(_bearer("ann", signed_by=OTHER_KEY), id="forged"),
        pytest.param(_bearer("ann", valid_for=-60), id="expired"),
        pytest.param(_bearer(""), id="no user"),
        pytest.param("Bearer not-a-token", id="not a token"),
        pytest.param("Basic YW5uOnB3", id="other scheme"),
    ],
)
def test_a_login_that_is_not_valid_keeps_the_public_limit(authorization: str) -> None:
    client = TestClient(app)
    limit = get_rate_limit_public_per_min()

    statuses = _statuses(client, "POST", PUBLIC_ROUTES[0], limit + 1, authorization=authorization)

    assert 429 not in statuses[:limit]
    assert 401 not in statuses
    assert statuses[limit] == 429


@pytest.mark.usefixtures("login_keys")
def test_a_user_id_that_utf8_cannot_write_is_counted() -> None:
    client = TestClient(app)

    assert _statuses(client, "POST", PUBLIC_ROUTES[0], 1, authorization=_bearer("\ud800")) == [415]


@pytest.mark.parametrize("path", ["/api/v1/convert", "/openapi.json"])
def test_tc_speed_008_guests_go_on_while_the_sign_in_keys_download(monkeypatch: pytest.MonkeyPatch, path: str) -> None:
    """Many signed-in requests that wait for the sign-in service must not stop a guest."""

    async def run() -> bool:
        guest_done = asyncio.Event()
        went_on: list[bool] = []

        def slow_check(*_args: object, **_kwargs: object) -> dict[str, str]:
            deadline = time.monotonic() + 2
            while not guest_done.is_set() and time.monotonic() < deadline:
                time.sleep(0.01)
            went_on.append(guest_done.is_set())
            return {"sub": "ann"}

        monkeypatch.setattr(abuse_controls, "verify_access_token", slow_check)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url="http://test") as client:
            # More than the 40 threads that the routes share.
            waiting = [asyncio.create_task(client.get(path, headers={"Authorization": "Bearer t"})) for _ in range(50)]
            await asyncio.sleep(0.2)
            await client.get("/api/v1/convert")
            guest_done.set()
            await asyncio.gather(*waiting)
        return len(went_on) == 50 and all(went_on)

    assert asyncio.run(run())
