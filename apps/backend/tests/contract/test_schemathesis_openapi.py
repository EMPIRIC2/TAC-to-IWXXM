"""TC-F34-001 - Schemathesis OpenAPI property suite against backend ASGI (F34 / #727).

Loads the live FastAPI OpenAPI document in-process (no network). Auth-protected
product routes use ``verify_supabase_token`` dependency override (published OpenAPI
intentionally has no Bearer scheme - F21). Hypothesis budget:
``max_examples`` ≤ 25 (``D-S069-01-budget`` / TC-F34-007).

Database routes: with ``SCHEMATHESIS_DATABASE=1`` and a migrated Postgres in
``DATABASE_URL`` (CI job ``schemathesis-database`` starts one), the suite runs
the routes that touch Postgres or a signed-in user, and the caller's ``sub`` is
a UUID, as Supabase issues. Without it, routes that read or write Postgres are
left out (work sessions, eval jobs, API keys, dissemination ops, contacts,
drafts and station defaults, privacy consent / delete / export, WIS2 setup,
Station health incidents / schedules) and ``sub`` is not a UUID, so the other
user-scoped routes answer 4xx before they reach a database.

``/auth/*`` is always left out: removed under F31 FE-direct (belt-and-suspenders).
"""

from __future__ import annotations

import os
import re
from collections.abc import Iterator

import httpx
import pytest
import schemathesis
from schemathesis import checks as st_checks

# Before importing the app (statistics / CORS side effects).
os.environ.setdefault("ENABLE_STATISTICS", "false")

from src.api import app
from src.routers import account as account_router
from src.routers import evaluation as evaluation_router
from src.services import account_deletion
from src.services.live_check import LiveCheckService, set_live_check_service
from src.services.map_data_providers import awc_metar_taf
from src.utilities.security import verify_supabase_token

# TC-F34-007 / AC7 - do not raise without AskQuestion.
_MAX_EXAMPLES = int(os.environ.get("SCHEMATHESIS_MAX_EXAMPLES", "25"))
if _MAX_EXAMPLES > 25:
    raise RuntimeError(
        f"SCHEMATHESIS_MAX_EXAMPLES={_MAX_EXAMPLES} exceeds locked ceiling 25 (TC-F34-007 / D-S069-01-budget)"
    )

# Database run (CI job with a Postgres service): SCHEMATHESIS_DATABASE=1.
_WITH_DATABASE = os.environ.get("SCHEMATHESIS_DATABASE") == "1"

# Routes that read or write Postgres-only tables; the no-database run leaves them out.
_DATABASE_PATH_PREFIXES: tuple[str, ...] = (
    "/api/v1/work-sessions",
    "/api/v1/eval",
    "/api/v1/api-keys",
    "/api/v1/dissemination/plans",
    "/api/v1/dissemination/audit",
    "/api/v1/dissemination/mappings",
    "/api/v1/dissemination/gateways",
    "/api/v1/privacy/consent",
    "/api/v1/privacy/delete",
    "/api/v1/privacy/export",
    "/api/v1/dissemination/contacts",
    "/api/v1/dissemination/drafts",
    # Reads the station defaults when a generated report names a station.
    "/api/v1/dissemination/heading",
    "/api/v1/dissemination/station-defaults",
    "/api/v1/wis2-setup",
    "/api/v1/station-health/incidents",
    "/api/v1/station-health/schedules",
)

# The database run covers only routes that touch Postgres or a signed-in user;
# the no-database run already covers the rest within the 10 minute ceiling.
_DATABASE_RUN_PREFIXES: tuple[str, ...] = (
    *_DATABASE_PATH_PREFIXES,
    "/api/v1/account",
    "/api/v1/profiles",
    "/api/v1/exchange-admin",
    "/api/v1/ingest/mass",
    "/api/v1/rule-hits",
    "/api/v1/privacy",
    "/api/v1/dissemination",
    "/api/v1/station-health",
    "/api/v1/live-map",
    "/api/v1/live-feed",
)

_EXCLUDED_PATH_PREFIXES: tuple[str, ...] = (
    "/auth/",
    *(() if _WITH_DATABASE else _DATABASE_PATH_PREFIXES),
)

# Supabase issues UUID subjects; the no-database run keeps a non-UUID one.
_TEST_SUB = "00000000-0000-4000-8000-000000000001" if _WITH_DATABASE else "test-user-id"


def _path_excluded(path: str) -> bool:
    """Return True when *path* is intentionally out of Schemathesis scope."""
    if _WITH_DATABASE and not any(path.startswith(prefix) for prefix in _DATABASE_RUN_PREFIXES):
        return True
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


class _NoReportResponse:
    """Feed reply for live check: 204, no report (no live network in this suite)."""

    status_code = 204
    text = ""


async def _no_evaluation_run(_job_id: str, _request: object) -> None:
    """Skip the background evaluation run, which fetches live feeds."""


@pytest.fixture
def schemathesis_app(monkeypatch: pytest.MonkeyPatch) -> Iterator[object]:
    """ASGI app with JWT gate overridden so protected routes are exercised.

    Outside services are stubbed: feeds answer "no report", the evaluation
    background run is skipped, and the Auth Admin delete succeeds. The server
    settings that routes answer 503 without (overlay signing secret, Auth
    Admin URL and key) get test values, so the routes run their real code.
    """

    async def override_verify_token() -> dict[str, str]:
        return {"sub": _TEST_SUB, "aud": "test-project", "role": "user"}

    app.dependency_overrides[verify_supabase_token] = override_verify_token
    # No live network: the AWC station lookup answers "no report" (204).
    awc_metar_taf.set_http_client(
        httpx.AsyncClient(transport=httpx.MockTransport(lambda _request: httpx.Response(204)))
    )
    set_live_check_service(LiveCheckService(http_get=lambda *_a, **_k: _NoReportResponse()))  # type: ignore[arg-type,return-value]
    monkeypatch.setattr(evaluation_router, "run_evaluation_job", _no_evaluation_run)
    monkeypatch.setattr(account_router, "get_supabase_url", lambda: "https://auth.example.test")
    monkeypatch.setattr(account_router, "get_supabase_secret_key", lambda: "test-secret")
    monkeypatch.setattr(account_deletion, "admin_delete_auth_user", lambda *_a, **_k: None)
    monkeypatch.setenv("PROFILE_OVERLAY_HMAC_SECRET", "test-overlay-secret")
    try:
        yield app
    finally:
        app.dependency_overrides.clear()
        awc_metar_taf.set_http_client(None)
        set_live_check_service(None)


@pytest.fixture
def api_schema(schemathesis_app: object) -> object:
    """Schemathesis schema from backend OpenAPI with budget + path filters."""
    config = _schemathesis_config()
    schema = schemathesis.openapi.from_asgi("/openapi.json", schemathesis_app, config=config)
    # Prefer filter over pytest.skip so excluded ops are not collected.
    for prefix in _EXCLUDED_PATH_PREFIXES:
        schema = schema.exclude(path_regex=f"^{re.escape(prefix.rstrip('/'))}")
    if _WITH_DATABASE:
        alternatives = "|".join(re.escape(prefix) for prefix in _DATABASE_RUN_PREFIXES)
        schema = schema.include(path_regex=f"^({alternatives})")
    return schema


schema = schemathesis.pytest.from_fixture("api_schema")


@pytest.mark.schemathesis
@schema.parametrize()
def test_openapi_no_unexpected_server_error(case: object) -> None:
    """Property: schema-valid requests must not yield unexpected 5xx (TC-F34-001)."""
    path = getattr(case, "path", "") or ""
    if _path_excluded(path):
        pytest.skip(f"excluded path {path}")

    case.call_and_validate(checks=(st_checks.not_a_server_error,))
