"""Health check route (EV-037 TD-3b).

[Corpus: ops] [Corpus: env] [Corpus: product §F13]
"""

from __future__ import annotations

import os

from fastapi import APIRouter, Response
from iwxxm_validate import rust_available

from src.schemas.conversion import HealthResponse

from .conversion_api_surface import api_surface

router = APIRouter(tags=["Health"])


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="API health",
    responses={503: {"model": HealthResponse, "description": "Rust Schematron validator is required and missing"}},
)
def health(response: Response) -> HealthResponse:
    """
    Check API health, conversion availability and the Schematron validator.

    With ``REQUIRE_NATIVE_VALIDATOR=1`` (set in the API image) a missing Rust
    validator answers 503, so a build that would skip Schematron never
    becomes ready.

    Parameters
    ----------
    response : Response
        Used to set the 503 status.

    Returns
    -------
    HealthResponse
        Health state.
    """
    try:
        test_metar = "METAR KJFK 231751Z 18012KT 10SM FEW040 15/07 A3005="
        _ = api_surface.convert_metar_tac_with_metadata(test_metar, validate=False)
        tac2iwxxm_available = True
        status = "healthy"
    except Exception:
        tac2iwxxm_available = False
        status = "degraded"
    schematron_available = rust_available()
    if not schematron_available:
        status = "degraded"
        if os.environ.get("REQUIRE_NATIVE_VALIDATOR", "").strip() == "1":
            response.status_code = 503
    return HealthResponse(
        status=status,
        version="0.1.0",
        tac2iwxxm_available=tac2iwxxm_available,
        schematron_available=schematron_available,
    )
