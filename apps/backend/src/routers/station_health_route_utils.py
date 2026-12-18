"""Shared helpers for Station health write routes: body limit, ICAO, user id (FR-094, FR-095).

[Corpus: api] [Corpus: tech-spec TR-13..TR-16]
"""

from __future__ import annotations

import re
from collections.abc import Awaitable, Callable, Mapping
from datetime import UTC, datetime
from typing import Final

from fastapi import HTTPException, Request

from src.utilities.token_subject import token_subject

_ICAO_RE: Final[re.Pattern[str]] = re.compile(r"^[A-Z][A-Z0-9]{3}$")


def body_limit(max_bytes: int) -> Callable[[Request], Awaitable[None]]:
    """
    Build a dependency that rejects bodies larger than ``max_bytes`` with 413.

    The ``Content-Length`` header is checked first; the body itself is
    measured too, so a missing or false header does not pass.

    Parameters
    ----------
    max_bytes : int
        Largest allowed body in bytes.

    Returns
    -------
    Callable[[Request], Awaitable[None]]
        FastAPI dependency.
    """

    async def _check(request: Request) -> None:
        """
        Raise 413 when the request body is too large.

        Parameters
        ----------
        request : Request
            Incoming request.

        Raises
        ------
        HTTPException
            413 when the body exceeds the limit.
        """
        declared = request.headers.get("content-length", "")
        too_big = HTTPException(status_code=413, detail=f"Request body must be at most {max_bytes} bytes")
        if declared.isdigit() and int(declared) > max_bytes:
            raise too_big
        if len(await request.body()) > max_bytes:
            raise too_big

    return _check


def normalize_icao(raw: str) -> str:
    """
    Strip and upper-case an ICAO code; reject anything else with 422.

    Parameters
    ----------
    raw : str
        Code from the path, query or body.

    Returns
    -------
    str
        Upper-case ICAO.

    Raises
    ------
    HTTPException
        422 when the code is not four characters, letter first.

    Examples
    --------
    >>> normalize_icao(" ttpp ")
    'TTPP'
    """
    text = (raw or "").strip()
    code = text.upper() if text.isascii() else ""
    if not _ICAO_RE.fullmatch(code):
        raise HTTPException(status_code=422, detail="ICAO must be 4 characters: a letter, then letters or digits")
    return code


def user_id(claims: Mapping[str, object] | None) -> str | None:
    """
    Return the user id (claims ``sub``), or ``None`` for guests.

    Parameters
    ----------
    claims : Mapping[str, object] | None
        Verified token claims.

    Returns
    -------
    str | None
        User id.

    Raises
    ------
    HTTPException
        401 when ``sub`` is too long or holds control characters.
    """
    return token_subject(claims)


def require_user_id(claims: Mapping[str, object]) -> str:
    """
    Return the user id of a verified token, or raise 401 when it has none.

    Parameters
    ----------
    claims : Mapping[str, object]
        Verified token claims.

    Returns
    -------
    str
        User id.

    Raises
    ------
    HTTPException
        401 when the claims carry no ``sub``.
    """
    sub = user_id(claims)
    if sub is None:
        raise HTTPException(status_code=401, detail="Sign in to change this")
    return sub


def iso(value: datetime | None) -> str | None:
    """
    Format an aware time as ISO 8601 UTC with ``Z``.

    Parameters
    ----------
    value : datetime | None
        Time, or ``None``.

    Returns
    -------
    str | None
        ISO text, or ``None``.
    """
    if value is None:
        return None
    return value.astimezone(UTC).isoformat().replace("+00:00", "Z")


__all__ = ["body_limit", "iso", "normalize_icao", "require_user_id", "user_id"]
