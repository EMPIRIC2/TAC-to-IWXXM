"""The public rate limit on the real app, whose routes come from ``include_router``.

[Corpus: nfr NFR-007] [Corpus: env RATE_LIMIT_PUBLIC_PER_MIN] [Corpus: api §Errors]
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from src.api import app
from src.utilities.abuse_controls import get_rate_limit_public_per_min
from src.utilities.security import verify_supabase_token

PUBLIC_ROUTES = ("/api/v1/convert", "/api/v1/lint-tac", "/api/v1/decode-tac", "/api/v1/validate")


def _statuses(client: TestClient, method: str, path: str, count: int, key: str = "one") -> list[int]:
    """Send ``count`` requests. A body that is refused still counts."""
    return [client.request(method, path, headers={"X-API-Key": key}).status_code for _ in range(count)]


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
