"""Privacy consent, usage analytics, error reports, export, delete (TR-17 / FR-100).

Server-side consent gate: events and error reports are refused unless the
newest consent row for the client allows them. Export and delete take the
``client_id`` in a JSON body, so it does not reach access logs.
"""

from __future__ import annotations

from collections.abc import Callable, Coroutine, Generator
from contextlib import contextmanager
from typing import Annotated, Any, cast
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Request, Response, status
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from slowapi import Limiter
from sqlalchemy.exc import SQLAlchemyError

try:
    from ..schemas.privacy import (
        AcceptedResponse,
        ClientIdRequest,
        ConsentRecord,
        ConsentRequest,
        ErrorReportRequest,
        PrivacyDeleteResponse,
        PrivacyExportResponse,
        UsageEventsRequest,
    )
    from ..schemas.privacy_fields import ClientId
    from ..services import privacy_store
    from ..services.privacy_scrub import scrub_optional, scrub_text
    from ..utilities.abuse_controls import _positive_int, get_limiter
except ImportError:  # pragma: no cover - script load
    from schemas.privacy import (  # type: ignore[no-redef]
        AcceptedResponse,
        ClientIdRequest,
        ConsentRecord,
        ConsentRequest,
        ErrorReportRequest,
        PrivacyDeleteResponse,
        PrivacyExportResponse,
        UsageEventsRequest,
    )
    from schemas.privacy_fields import ClientId  # type: ignore[no-redef]
    from services import privacy_store  # type: ignore[no-redef]
    from services.privacy_scrub import scrub_optional, scrub_text  # type: ignore[no-redef]
    from utilities.abuse_controls import _positive_int, get_limiter  # type: ignore[no-redef]

PREFIX = "/api/v1/privacy"
CONSENT_MAX_BYTES = 4 * 1024
EVENTS_MAX_BYTES = 32 * 1024
ERROR_REPORT_MAX_BYTES = 16 * 1024
CLIENT_ID_MAX_BYTES = 1024
BODY_CAPS = {
    f"{PREFIX}/consent": CONSENT_MAX_BYTES,
    f"{PREFIX}/events": EVENTS_MAX_BYTES,
    f"{PREFIX}/error-reports": ERROR_REPORT_MAX_BYTES,
    f"{PREFIX}/export": CLIENT_ID_MAX_BYTES,
    f"{PREFIX}/delete": CLIENT_ID_MAX_BYTES,
}
"""Per-route body caps; every POST route of this router must be listed."""

_Handler = Callable[[Request], Coroutine[Any, Any, Response]]


def _too_large(cap: int) -> JSONResponse:
    """
    413 response for an oversized body.

    Parameters
    ----------
    cap : int
        Max bytes.

    Returns
    -------
    JSONResponse
        413 with ``payload_too_large``.
    """
    return JSONResponse(
        status_code=status.HTTP_413_CONTENT_TOO_LARGE,
        content={"detail": {"code": "payload_too_large", "max_bytes": cap}},
    )


def _declared_length(request: Request) -> int:
    """
    Content-Length header as int, or -1 when absent or invalid.

    Parameters
    ----------
    request : Request
        Incoming request.

    Returns
    -------
    int
        Declared length.
    """
    raw = request.headers.get("content-length", "")
    return int(raw) if raw.isdigit() else -1


async def read_capped_body(request: Request, cap: int) -> bytes | None:
    """
    Read the body chunk by chunk and stop as soon as it passes ``cap``.

    Parameters
    ----------
    request : Request
        Incoming request.
    cap : int
        Max bytes.

    Returns
    -------
    bytes or None
        The body, or None when it is larger than ``cap``.
    """
    chunks: list[bytes] = []
    size = 0
    async for chunk in request.stream():
        size += len(chunk)
        if size > cap:
            return None
        chunks.append(chunk)
    return b"".join(chunks)


class BodyCapRoute(APIRoute):
    """
    Route that rejects bodies over ``BODY_CAPS`` while streaming, before JSON parsing.

    Attributes
    ----------
    (inherited)
        FastAPI ``APIRoute`` fields.
    """

    def get_route_handler(self) -> _Handler:
        """
        Wrap the FastAPI handler with the body-size check.

        Returns
        -------
        callable
            Request handler.
        """
        handler = super().get_route_handler()
        cap = BODY_CAPS.get(self.path) if "POST" in (self.methods or set()) else None
        if cap is None:
            return handler

        async def capped(request: Request) -> Response:
            """
            Check Content-Length, stream the body up to the cap, then run the handler.

            Parameters
            ----------
            request : Request
                Incoming request.

            Returns
            -------
            Response
                413 or the handler response.
            """
            if _declared_length(request) > cap:
                return _too_large(cap)
            body = await read_capped_body(request, cap)
            if body is None:
                return _too_large(cap)
            # Starlette's ``Request.body()`` returns ``_body`` when set, so FastAPI parses these bytes.
            request._body = body
            return await handler(request)

        return capped


router = APIRouter(prefix=PREFIX, tags=["Privacy"], route_class=BodyCapRoute)
_limiter = get_limiter()


def _events_limit() -> str:
    """
    Usage-event rate limit.

    Returns
    -------
    str
        ``N/minute`` from ``RATE_LIMIT_PRIVACY_EVENTS_PER_MIN`` (default 60).
    """
    return f"{_positive_int('RATE_LIMIT_PRIVACY_EVENTS_PER_MIN', 60)}/minute"


def _errors_limit() -> str:
    """
    Error-report rate limit.

    Returns
    -------
    str
        ``N/minute`` from ``RATE_LIMIT_PRIVACY_ERRORS_PER_MIN`` (default 20).
    """
    return f"{_positive_int('RATE_LIMIT_PRIVACY_ERRORS_PER_MIN', 20)}/minute"


def _privacy_limit() -> str:
    """
    Consent, export, and delete rate limit.

    Returns
    -------
    str
        ``N/minute`` from ``RATE_LIMIT_PRIVACY_PER_MIN`` (default 20).
    """
    return f"{_positive_int('RATE_LIMIT_PRIVACY_PER_MIN', 20)}/minute"


def _typed_limit(limiter: Limiter, limit_value: Callable[[], str]) -> Callable[..., Any]:
    """
    Wrap slowapi ``limit`` with a typed decorator.

    Parameters
    ----------
    limiter : Limiter
        Process limiter.
    limit_value : callable
        Slowapi limit expression.

    Returns
    -------
    callable
        Decorator compatible with FastAPI handlers.
    """
    limiter_any = cast(Any, limiter)
    return cast(Callable[..., Any], limiter_any.limit(limit_value))


def _error(status_code: int, code: str) -> HTTPException:
    """
    HTTP error with a machine-readable code.

    Parameters
    ----------
    status_code : int
        HTTP status.
    code : str
        Error code.

    Returns
    -------
    HTTPException
        Exception with ``detail={"code": code}``.
    """
    return HTTPException(status_code=status_code, detail={"code": code})


@contextmanager
def store_guard() -> Generator[None]:
    """
    Map store failures to 503 ``privacy_store_unavailable``.

    Returns
    -------
    Generator[None]
        Context manager; the body runs inside the guard.

    Yields
    ------
    None
        Body runs inside the guard.

    Raises
    ------
    HTTPException
        503 when ``DATABASE_URL`` is unset or the database errors.
    """
    try:
        yield
    except (privacy_store.PrivacyStoreUnavailableError, SQLAlchemyError) as exc:
        raise _error(status.HTTP_503_SERVICE_UNAVAILABLE, "privacy_store_unavailable") from exc


def _require_consent(client_id: UUID, flag: str, code: str) -> None:
    """
    Refuse with 403 unless the newest consent allows ``flag``.

    Parameters
    ----------
    client_id : UUID
        Browser id.
    flag : str
        ``analytics`` or ``error_reports``.
    code : str
        Error code for 403.

    Raises
    ------
    HTTPException
        403 when consent is missing or withdrawn.
    """
    with store_guard():
        current = privacy_store.latest_consent(client_id)
    if current is None or not current[flag]:
        raise _error(status.HTTP_403_FORBIDDEN, code)


ClientIdQuery = Annotated[ClientId, Query(description="Anonymous browser id (UUID version 4).")]


@router.post("/consent", status_code=status.HTTP_201_CREATED, response_model=ConsentRecord)
@_typed_limit(_limiter, _privacy_limit)
def post_consent(request: Request, body: ConsentRequest) -> dict[str, Any]:
    """
    Record a consent choice for usage analytics and error reports.

    Parameters
    ----------
    request : Request
        Incoming request (rate limit).
    body : ConsentRequest
        The choice.

    Returns
    -------
    dict
        Stored consent record.
    """
    with store_guard():
        return privacy_store.record_consent(
            body.client_id,
            analytics=body.analytics,
            error_reports=body.error_reports,
            source=body.source,
            dnt=body.dnt,
        )


@router.get("/consent", response_model=ConsentRecord)
@_typed_limit(_limiter, _privacy_limit)
def get_consent(request: Request, client_id: ClientIdQuery) -> dict[str, Any]:
    """
    Read the current consent choice for a browser.

    Parameters
    ----------
    request : Request
        Incoming request (rate limit).
    client_id : UUID
        Browser id.

    Returns
    -------
    dict
        Newest consent record.

    Raises
    ------
    HTTPException
        404 ``consent_not_found`` when the browser never chose.
    """
    with store_guard():
        current = privacy_store.latest_consent(client_id)
    if current is None:
        raise _error(status.HTTP_404_NOT_FOUND, "consent_not_found")
    return current


@router.post("/events", status_code=status.HTTP_202_ACCEPTED, response_model=AcceptedResponse)
@_typed_limit(_limiter, _events_limit)
def post_events(request: Request, body: UsageEventsRequest) -> dict[str, int]:
    """
    Store usage events when the browser allowed usage analytics.

    Parameters
    ----------
    request : Request
        Incoming request (rate limit).
    body : UsageEventsRequest
        1 to 50 events.

    Returns
    -------
    dict
        ``{"accepted": n}``.
    """
    _require_consent(body.client_id, "analytics", "analytics_consent_required")
    with store_guard():
        accepted = privacy_store.insert_usage_events(body.client_id, [event.model_dump() for event in body.events])
    return {"accepted": accepted}


@router.post("/error-reports", status_code=status.HTTP_202_ACCEPTED, response_model=AcceptedResponse)
@_typed_limit(_limiter, _errors_limit)
def post_error_report(request: Request, body: ErrorReportRequest) -> dict[str, int]:
    """
    Store one error report when the browser allowed error reports.

    Email addresses, URL query strings, and report text are removed from the
    message and stack before storage.

    Parameters
    ----------
    request : Request
        Incoming request (rate limit).
    body : ErrorReportRequest
        The report.

    Returns
    -------
    dict
        ``{"accepted": 1}``.
    """
    _require_consent(body.client_id, "error_reports", "error_reports_consent_required")
    report = {
        "kind": body.kind,
        "message": scrub_text(body.message),
        "page": body.page,
        "browser": body.browser,
        "stack": scrub_optional(body.stack),
        "occurred_at": body.occurred_at,
    }
    with store_guard():
        privacy_store.insert_error_report(body.client_id, report)
    return {"accepted": 1}


@router.post("/export", response_model=PrivacyExportResponse)
@_typed_limit(_limiter, _privacy_limit)
def post_export(request: Request, body: ClientIdRequest) -> dict[str, Any]:
    """
    Export everything stored for a browser, newest first.

    Parameters
    ----------
    request : Request
        Incoming request (rate limit).
    body : ClientIdRequest
        ``{"client_id": ...}``.

    Returns
    -------
    dict
        Consent history, usage events, and error reports.
    """
    with store_guard():
        return privacy_store.export_client_data(body.client_id)


@router.post("/delete", response_model=PrivacyDeleteResponse)
@_typed_limit(_limiter, _privacy_limit)
def post_delete(request: Request, body: ClientIdRequest) -> dict[str, Any]:
    """
    Delete a browser's usage events and error reports and turn consent off.

    A ``delete`` consent row is appended only when the browser already has a
    consent record; otherwise ``consent`` is null.

    Parameters
    ----------
    request : Request
        Incoming request (rate limit).
    body : ClientIdRequest
        ``{"client_id": ...}``.

    Returns
    -------
    dict
        Deleted counts and the new consent record.
    """
    with store_guard():
        return privacy_store.delete_client_data(body.client_id)


# Tests may rebind the process limiter.
limiter = _limiter
