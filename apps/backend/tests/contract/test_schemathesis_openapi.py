"""TC-F34-001 - Schemathesis OpenAPI property suite against backend ASGI (F34 / #727).

Loads the live FastAPI OpenAPI document in-process (no network). Auth-protected
product routes use ``verify_supabase_token`` dependency override (published OpenAPI
intentionally has no Bearer scheme - F21). Hypothesis budget:
``max_examples`` ≤ 25 (``D-S069-01-budget`` / TC-F34-007).

Exclusions (explicit - not silent large skips):
- ``/api/v1/work-sessions*`` - needs Postgres session store
- ``/api/v1/eval/*`` - needs job/persistence store
- ``/api/v1/api-keys*`` - needs the Postgres ``api_keys`` table; without a
  database the routes answer 503 by design (unit-covered in
  ``test_api_key_auth_nfr007.py``)
- ``/auth/*`` - removed under F31 FE-direct (exclude kept as belt-and-suspenders)
- Dissemination **ops** JWT/DB routes (plans / audit / mappings / gateways) —
  need Postgres ``DATABASE_URL`` + UUID ``sub`` (EV-936). Public
  ``/dissemination/preflight`` + ``/send`` stay in scope.
- UI redesign phase 3 / 4 store routes (privacy consent / delete / export,
  dissemination contacts / drafts / station defaults, WIS2 setup, Station
  health incidents / schedules) - read and write Postgres tables; with no
  database they cannot answer. Covered by their backend unit tests listed in
  ``tests/contracts/openapi-interactions.json``.

Those surfaces stay covered by unit/integration tests.
"""

from __future__ import annotations

import os
from collections.abc import Iterator

import httpx
import pytest
import schemathesis
from schemathesis import checks as st_checks

# Before importing the app (statistics / CORS side effects).
os.environ.setdefault("ENABLE_STATISTICS", "false")

from src.api import app
from src.services.map_data_providers import awc_metar_taf
from src.utilities.security import verify_supabase_token

# TC-F34-007 / AC7 - do not raise without AskQuestion.
_MAX_EXAMPLES = int(os.environ.get("SCHEMATHESIS_MAX_EXAMPLES", "25"))
if _MAX_EXAMPLES > 25:
    raise RuntimeError(
        f"SCHEMATHESIS_MAX_EXAMPLES={_MAX_EXAMPLES} exceeds locked ceiling 25 (TC-F34-007 / D-S069-01-budget)"
    )

_EXCLUDED_PATH_PREFIXES: tuple[str, ...] = (
    "/api/v1/work-sessions",
    "/api/v1/eval",
    "/api/v1/api-keys",
    "/auth/",
    "/api/v1/dissemination/plans",
    "/api/v1/dissemination/audit",
    "/api/v1/dissemination/mappings",
    "/api/v1/dissemination/gateways",
    "/api/v1/privacy/consent",
    "/api/v1/privacy/delete",
    "/api/v1/privacy/export",
    "/api/v1/dissemination/contacts",
    "/api/v1/dissemination/drafts",
    "/api/v1/dissemination/station-defaults",
    "/api/v1/wis2-setup",
    "/api/v1/station-health/incidents",
    "/api/v1/station-health/schedules",
)


def _path_excluded(path: str) -> bool:
    """Return True when *path* is intentionally out of Schemathesis scope."""
    return any(path == prefix or path.startswith(prefix) for prefix in _EXCLUDED_PATH_PREFIXES)


def _schemathesis_config() -> object:
    """Build Schemathesis Config for the OpenAPI ASGI suite (TC-F34-001).

    ``POST /api/v1/validation/validate-multi`` nests ``items`` (1..100) of
    ``ValidationRequest`` with layer enums. Hypothesis discards many drafts on
    Linux CI and raises ``FailedHealthCheck: filter_too_much`` unless suppressed
    (BUG-2026-10-29-schemathesis-api / HF-schemathesis-api-failures).
    """
    return schemathesis.Config.from_dict(
        {
            "generation": {"max-examples": _MAX_EXAMPLES},
            # Nested batch bodies filter heavily; keep generating within budget.
            "suppress-health-check": ["filter_too_much"],
            # Documented placeholder 501 on /api/v1/ingest-collect is expected (not a bug).
            "checks": {
                "not_a_server_error": {
                    "expected-statuses": ["2xx", "4xx", "501"],
                }
            },
        }
    )


@pytest.fixture
def schemathesis_app() -> Iterator[object]:
    """ASGI app with JWT gate overridden so protected routes are exercised."""

    async def override_verify_token() -> dict[str, str]:
        return {"sub": "test-user-id", "aud": "test-project", "role": "user"}

    app.dependency_overrides[verify_supabase_token] = override_verify_token
    # No live network: the AWC station lookup answers "no report" (204).
    awc_metar_taf.set_http_client(
        httpx.AsyncClient(transport=httpx.MockTransport(lambda _request: httpx.Response(204)))
    )
    try:
        yield app
    finally:
        app.dependency_overrides.clear()
        awc_metar_taf.set_http_client(None)


@pytest.fixture
def api_schema(schemathesis_app: object) -> object:
    """Schemathesis schema from backend OpenAPI with budget + path filters."""
    config = _schemathesis_config()
    schema = schemathesis.openapi.from_asgi("/openapi.json", schemathesis_app, config=config)
    # Prefer filter over pytest.skip so excluded ops are not collected.
    return (
        schema.exclude(path_regex=r"^/api/v1/work-sessions")
        .exclude(path_regex=r"^/api/v1/eval")
        .exclude(path_regex=r"^/api/v1/api-keys")
        .exclude(path_regex=r"^/auth")
        .exclude(path_regex=r"^/api/v1/dissemination/plans")
        .exclude(path_regex=r"^/api/v1/dissemination/audit")
        .exclude(path_regex=r"^/api/v1/dissemination/mappings")
        .exclude(path_regex=r"^/api/v1/dissemination/gateways")
        .exclude(path_regex=r"^/api/v1/privacy/consent")
        .exclude(path_regex=r"^/api/v1/privacy/delete")
        .exclude(path_regex=r"^/api/v1/privacy/export")
        .exclude(path_regex=r"^/api/v1/dissemination/contacts")
        .exclude(path_regex=r"^/api/v1/dissemination/drafts")
        .exclude(path_regex=r"^/api/v1/dissemination/station-defaults")
        .exclude(path_regex=r"^/api/v1/wis2-setup")
        .exclude(path_regex=r"^/api/v1/station-health/incidents")
        .exclude(path_regex=r"^/api/v1/station-health/schedules")
    )


schema = schemathesis.pytest.from_fixture("api_schema")


@pytest.mark.schemathesis
@schema.parametrize()
def test_openapi_no_unexpected_server_error(case: object) -> None:
    """Property: schema-valid requests must not yield unexpected 5xx (TC-F34-001)."""
    path = getattr(case, "path", "") or ""
    if _path_excluded(path):
        pytest.skip(f"excluded path {path}")

    case.call_and_validate(checks=(st_checks.not_a_server_error,))
