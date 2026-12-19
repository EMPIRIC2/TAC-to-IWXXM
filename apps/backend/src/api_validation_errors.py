"""Safe 422 bodies for request validation errors [Corpus: api] [Corpus: tests].

FastAPI's default handler echoes each error's ``input`` and ``ctx``. That
echo fails (HTTP 500) for ``NaN``, ``Infinity``, deep nesting and lone
surrogates, and it repeats rejected secrets such as passwords. This handler
returns ``detail`` as a list of ``{loc, msg, type}`` only, with every text
made UTF-8 safe and short.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from typing import Final, cast

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

MAX_ERRORS: Final[int] = 50
MAX_LOC_PARTS: Final[int] = 16
MAX_TEXT: Final[int] = 200


def safe_text(value: object, limit: int = MAX_TEXT) -> str:
    """Return ``value`` as UTF-8 safe text of at most ``limit`` characters.

    Parameters
    ----------
    value : object
        Any value.
    limit : int
        Largest length kept.

    Returns
    -------
    str
        Text with lone surrogates replaced by ``?``.
    """
    return str(value).encode("utf-8", "replace").decode("utf-8")[:limit]


def _loc_part(part: object) -> int | str:
    """Return one location part as an int or safe text.

    Parameters
    ----------
    part : object
        Location part (field name, index or dict key).

    Returns
    -------
    int | str
        Index, or safe text of at most 64 characters.
    """
    if isinstance(part, int) and not isinstance(part, bool):
        return part
    return safe_text(part, 64)


def safe_errors(errors: Sequence[object]) -> list[dict[str, object]]:
    """Reduce validation errors to ``loc``, ``msg`` and ``type``.

    Parameters
    ----------
    errors : Sequence[object]
        Errors from ``RequestValidationError.errors()``.

    Returns
    -------
    list[dict[str, object]]
        At most ``MAX_ERRORS`` errors without ``input`` or ``ctx``.
    """
    out: list[dict[str, object]] = []
    for error in errors[:MAX_ERRORS]:
        empty: dict[str, object] = {}
        item: Mapping[str, object] = cast("Mapping[str, object]", error) if isinstance(error, Mapping) else empty
        loc = item.get("loc", ())
        parts = list(cast("Sequence[object]", loc))[:MAX_LOC_PARTS] if isinstance(loc, (list, tuple)) else []
        out.append(
            {
                "loc": [_loc_part(part) for part in parts],
                "msg": safe_text(item.get("msg", "Invalid value.")),
                "type": safe_text(item.get("type", "value_error"), 64),
            }
        )
    return out


async def request_validation_handler(_request: Request, exc: Exception) -> JSONResponse:
    """Return a 422 that never echoes the rejected input.

    Parameters
    ----------
    _request : Request
        Incoming request (not used).
    exc : Exception
        The ``RequestValidationError``.

    Returns
    -------
    JSONResponse
        422 with ``detail`` = list of ``{loc, msg, type}``.
    """
    errors: Sequence[object] = exc.errors() if isinstance(exc, RequestValidationError) else ()
    return JSONResponse(status_code=422, content={"detail": safe_errors(errors)})


def install_validation_errors(app: FastAPI) -> None:
    """Register the safe handler for ``RequestValidationError``.

    Parameters
    ----------
    app : FastAPI
        Application.
    """
    app.add_exception_handler(RequestValidationError, request_validation_handler)


__all__ = ["install_validation_errors", "request_validation_handler", "safe_errors", "safe_text"]
