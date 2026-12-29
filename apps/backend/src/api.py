"""The API application: middlewares, error shape and routes. [Corpus: api]"""

from __future__ import annotations

import logging
import os
import pathlib
import sys
from collections.abc import Awaitable, Callable

from src.api_body_limit import BodyLimitMiddleware
from src.api_http_helpers import ConvertRequestLoggingMiddleware, make_custom_openapi
from src.api_text_guard import NulTextGuardMiddleware

# Add src directory to path for imports (for local uvicorn execution)
sys.path.insert(0, str(pathlib.Path(__file__).parent))

from fastapi import Depends, FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware

from src.api_cors import get_cors_allowed_headers, get_cors_origins, is_dev_cors_relaxation_enabled
from src.api_errors import install_errors, refuse_unknown_query
from src.config.icao_opmet import get_translation_centre_info
from src.routers import (
    account,
    api_keys,
    beta_pages,
    catalogs,
    checks,
    convert,
    health,
    live_check,
    live_map,
    rule_hits,
    station_health,
    station_health_eval,
    work_sessions,
    work_sessions_trash,
)
from src.services.database import database_lifespan
from src.utilities.abuse_controls import install_abuse_controls
from src.utilities.api_key_auth import install_api_key_auth
from src.utilities.observability import install_fastapi_observability, setup_logging
from src.utilities.sentry_init import init_sentry

setup_logging("backend")
logger = logging.getLogger(__name__)
init_sentry(service_name="backend")

app = FastAPI(
    title="TAC to IWXXM API",
    version="0.1.0",
    description=(
        "Convert aviation weather reports in TAC (METAR, SPECI, TAF, SIGMET, AIRMET and advisories) "
        "to IWXXM, and check TAC or IWXXM. Inputs and answers are JSON. Every error has the same "
        "shape: code, message and hint."
    ),
    lifespan=database_lifespan,
    dependencies=[Depends(refuse_unknown_query)],
    openapi_tags=[
        {"name": "Convert and check", "description": "Convert TAC to IWXXM, and check TAC or IWXXM"},
        {"name": "Catalogs", "description": "IWXXM versions, rule codes and code names"},
        {"name": "Health", "description": "State of the API"},
    ],
)

install_fastapi_observability(app=app, service_name="backend")
install_abuse_controls(app)
install_api_key_auth(app)
install_errors(app)  # one error shape; no input values in it (NaN, surrogates, secrets)
app.add_middleware(NulTextGuardMiddleware)  # 422 for JSON text Postgres cannot store (NUL)
app.add_middleware(BodyLimitMiddleware)  # 64 KB cap on Beta write paths, before the body is read


allowed_origins = get_cors_origins()
allowed_headers = get_cors_allowed_headers()
dev_cors_relaxed = is_dev_cors_relaxation_enabled()

_CORS_METHODS = ["GET", "POST", "PATCH", "DELETE", "OPTIONS"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=_CORS_METHODS,
    allow_headers=allowed_headers,
)

app.add_middleware(ConvertRequestLoggingMiddleware)

logger.info(
    "[CORS] Configured relaxed_mode=%s allow_origins=%s allow_methods=%s allow_headers=%s allow_credentials=%s",
    dev_cors_relaxed,
    allowed_origins,
    _CORS_METHODS,
    allowed_headers,
    True,
)


def _warn_if_dev_cors_relaxed(enabled: bool) -> None:
    """
    Internal helper ``_warn_if_dev_cors_relaxed``.

    Parameters
    ----------
    enabled : object
        Argument ``enabled``.
    """
    if enabled:
        logger.warning(
            "[CORS] ENABLE_DEV_CORS_RELAXATION is active: localhost:5173 added and preflight headers set to '*'"
        )


_warn_if_dev_cors_relaxed(dev_cors_relaxed)


@app.middleware("http")
async def add_translation_centre_headers(
    request: Request,
    call_next: Callable[[Request], Awaitable[Response]],
) -> Response:
    """
    Add ICAO Translation Centre identification headers to all responses.

    Parameters
    ----------
    request : object
        Argument ``request``.
    call_next : object
        Argument ``call_next``.

    Returns
    -------
    object
        Return value.
    """
    response = await call_next(request)

    try:
        centre_info = get_translation_centre_info()
        if centre_info.get("translationCentreDesignator"):
            response.headers["X-Translation-Centre"] = centre_info["translationCentreDesignator"].strip()
        if centre_info.get("translationCentreName"):
            response.headers["X-Translation-Centre-Name"] = centre_info["translationCentreName"].strip()
        if centre_info.get("icaoLocationIndicator"):
            response.headers["X-ICAO-Location-Indicator"] = centre_info["icaoLocationIndicator"].strip()
    except Exception as e:
        logger.debug(f"Translation Centre headers not configured: {e}")

    return response


custom_openapi = make_custom_openapi(app)
app.openapi = custom_openapi

try:
    # Trash, export and import first: /trash and /export are not session ids.
    app.include_router(
        work_sessions_trash.router,
        prefix="/api/v1/work-sessions",
        tags=["Work Sessions"],
    )
    app.include_router(
        work_sessions.router,
        prefix="/api/v1/work-sessions",
        tags=["Work Sessions"],
    )
    logger.info("DEBUG: included work_sessions router successfully")
except Exception as e:  # pragma: no cover - defensive
    logger.error(f"DEBUG: Failed to include work_sessions router: {e}", exc_info=True)

try:
    app.include_router(api_keys.router)
    app.include_router(rule_hits.router)
    app.include_router(account.router)
    app.include_router(health.router)
    app.include_router(convert.router)
    app.include_router(checks.router)
    app.include_router(catalogs.router)
    app.include_router(live_map.router)
    app.include_router(live_check.router)
    app.include_router(beta_pages.router)
    app.include_router(station_health_eval.router)
    app.include_router(station_health.router)
    logger.info("DEBUG: included TD-3b routers successfully")
except Exception as e:  # pragma: no cover - defensive
    logger.error(f"DEBUG: Failed to include TD-3b routers: {e}", exc_info=True)

# F31 amend: FE-direct Supabase Auth; packages/auth is JWKS + proxy only.
# Ensure SUPABASE_URL is available for JWKS verification on work-sessions.
try:
    from metar_shared.supabase_env import get_supabase_url

    os.environ["SUPABASE_URL"] = get_supabase_url()
    logger.info("DEBUG: auth JWKS env primed (no /auth HTTP router; FE-direct)")
except Exception as e:  # pragma: no cover - defensive
    logger.error(f"DEBUG: Failed to prime auth JWKS env: {e}", exc_info=True)

logger.info(f"DEBUG: total routes = {len(app.routes)}")

__all__ = ["app"]
