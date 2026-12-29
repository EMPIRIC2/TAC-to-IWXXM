"""One shape for every error answer: ``code``, ``message`` and ``hint``.

A request that fails validation answers 422 and names the input, but never repeats
the value. A value can be a secret, or text that cannot be written back as JSON
(NaN, an unpaired surrogate). [Corpus: api §Errors] [Corpus: fr FR-105]
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from http import HTTPStatus
from typing import Any, Final, cast

from fastapi import FastAPI, HTTPException, Request
from fastapi.dependencies.utils import get_flat_dependant
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from slowapi.errors import RateLimitExceeded
from starlette.exceptions import HTTPException as StarletteHTTPException

from src.models.public_api import ErrorResponse

MAX_ERRORS: Final[int] = 5
MAX_TEXT: Final[int] = 200
_REFERENCE_HINT: Final[str] = "The API reference lists the inputs of each route."


def safe_text(value: object, limit: int = MAX_TEXT) -> str:
    """
    Return text that can always be written as JSON.

    Parameters
    ----------
    value : object
        Text to clean.
    limit : int
        Longest text to keep.

    Returns
    -------
    str
        Text without unpaired surrogates, cut to ``limit``.
    """
    return str(value).encode("utf-8", "replace").decode("utf-8")[:limit]


def error_body(status: int, message: str, code: str | None = None, hint: str | None = None) -> dict[str, Any]:
    """
    Build the body of an error answer.

    Parameters
    ----------
    status : int
        HTTP status.
    message : str
        What went wrong.
    code : str | None
        Short name; the name of the HTTP status when absent.
    hint : str | None
        What to do.

    Returns
    -------
    dict[str, Any]
        ``code``, ``message`` and ``hint``.
    """
    return ErrorResponse(code=code or HTTPStatus(status).name.lower(), message=message, hint=hint).model_dump()


def api_error(status: int, code: str, message: str, hint: str | None = None) -> HTTPException:
    """
    Build the exception for a request the API refuses.

    Parameters
    ----------
    status : int
        HTTP status.
    code : str
        Short name of the error.
    message : str
        What went wrong.
    hint : str | None
        What to do.

    Returns
    -------
    HTTPException
        Exception to raise.
    """
    return HTTPException(status_code=status, detail=error_body(status, message, code, hint))


def _http_error(_request: Request, exc: Exception) -> JSONResponse:
    """
    Answer an ``HTTPException``.

    Parameters
    ----------
    _request : Request
        Request, not used.
    exc : Exception
        Raised exception.

    Returns
    -------
    JSONResponse
        Error answer.
    """
    error = cast("StarletteHTTPException", exc)
    detail = cast("object", error.detail)
    fields = cast("Mapping[str, Any]", detail) if isinstance(detail, Mapping) else {"message": detail}
    message = fields.get("message") or HTTPStatus(error.status_code).phrase
    code, hint = cast("str | None", fields.get("code")), cast("str | None", fields.get("hint"))
    body = error_body(error.status_code, str(message), code, hint)
    return JSONResponse(status_code=error.status_code, content=body, headers=error.headers)


def _input_name(location: object) -> str:
    """
    Name the input an error is about.

    Parameters
    ----------
    location : object
        Location of a pydantic error, for example ``("body", "tac")``.

    Returns
    -------
    str
        Name such as ``tac``; empty when the whole body is wrong.
    """
    parts = list(cast("Sequence[object]", location)) if isinstance(location, (list, tuple)) else []
    if parts and parts[0] in {"body", "query", "path", "header"}:
        parts = parts[1:]
    return ".".join(safe_text(part, 64) for part in parts[:8])


def _sentence(error: Mapping[str, object]) -> str:
    """
    Say what is wrong with one input.

    Parameters
    ----------
    error : Mapping[str, object]
        Pydantic error.

    Returns
    -------
    str
        Name of the input and the reason.
    """
    name = _input_name(error.get("loc"))
    if error.get("type") == "extra_forbidden":
        return f"Unknown input: {name}"
    reason = safe_text(error.get("msg", "Invalid value"))
    return f"{name}: {reason}" if name else reason


def validation_body(errors: Sequence[Any]) -> dict[str, Any]:
    """
    Build the 422 body for a request that fails validation.

    Parameters
    ----------
    errors : Sequence[Any]
        Pydantic errors.

    Returns
    -------
    dict[str, Any]
        Error body that names each wrong input, but not its value.
    """
    kinds = {error.get("type") for error in errors}
    code = "unknown_input" if kinds == {"extra_forbidden"} else "invalid_input"
    message = "; ".join(_sentence(error) for error in errors[:MAX_ERRORS])
    return error_body(422, message or "Invalid request", code, _REFERENCE_HINT)


def _validation_error(_request: Request, exc: Exception) -> JSONResponse:
    """
    Answer a request that fails validation.

    Parameters
    ----------
    _request : Request
        Request, not used.
    exc : Exception
        Raised exception.

    Returns
    -------
    JSONResponse
        422 answer.
    """
    return JSONResponse(status_code=422, content=validation_body(cast("RequestValidationError", exc).errors()))


def rate_limit_error(_request: Request, exc: Exception) -> JSONResponse:
    """
    Answer a request over the rate limit.

    Parameters
    ----------
    _request : Request
        Request, not used.
    exc : Exception
        Raised exception.

    Returns
    -------
    JSONResponse
        429 answer.
    """
    limit = cast("RateLimitExceeded", exc).detail
    return JSONResponse(
        status_code=429,
        content=error_body(429, f"Too many requests. The limit is {limit}.", hint="Wait a minute, then try again."),
    )


def install_errors(app: FastAPI) -> None:
    """
    Give every error of the app the shared shape.

    Parameters
    ----------
    app : FastAPI
        Application.
    """
    app.add_exception_handler(StarletteHTTPException, _http_error)
    app.add_exception_handler(RequestValidationError, _validation_error)


def refuse_unknown_query(request: Request) -> None:
    """
    Refuse a query input that the route does not take, by name.

    Parameters
    ----------
    request : Request
        Request after routing.

    Raises
    ------
    HTTPException
        422 when the route does not know the input.
    """
    known = {field.alias for field in get_flat_dependant(request.scope["route"].dependant).query_params}
    unknown = [safe_text(name, 64) for name in request.query_params if name not in known]
    if unknown:
        names = ", ".join(sorted(set(unknown))[:MAX_ERRORS])
        raise api_error(422, "unknown_input", f"Unknown input: {names}", _REFERENCE_HINT)


def require_json(request: Request) -> None:
    """
    Refuse a body that is not JSON.

    Parameters
    ----------
    request : Request
        Request.

    Raises
    ------
    HTTPException
        415 for any other content type.
    """
    content_type = request.headers.get("content-type", "").split(";")[0].strip().lower()
    if content_type != "application/json":
        raise api_error(
            415,
            "unsupported_media_type",
            "This route takes JSON.",
            "Send the inputs as JSON with the header Content-Type: application/json.",
        )


__all__ = [
    "api_error",
    "error_body",
    "install_errors",
    "rate_limit_error",
    "refuse_unknown_query",
    "require_json",
    "safe_text",
    "validation_body",
]
