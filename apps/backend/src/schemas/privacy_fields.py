"""Field rules for the privacy request bodies (TR-17).

Allowlists for app paths, browser families, and error names, plus the
character rules for free-text fields. The API image cannot read the frontend
route table, so the route paths are copied here.
"""

from __future__ import annotations

import re
from typing import Annotated, Literal, get_args
from uuid import UUID

from pydantic import BeforeValidator, Field

AppPage = Literal[
    "/",
    "/results",
    "/history",
    "/rule-catalogs",
    "/code-names",
    "/glossary",
    "/live-map",
    "/station-health",
    "/live-feed",
    "/dissemination",
    "/preferences",
    "/help",
    "/profile",
    "/privacy",
    "/wis2-setup",
    "/login",
    "/register",
    "/reset-password",
    "/other",
]
"""App route paths; the client maps any other path to ``/other``."""

APP_PAGES: frozenset[str] = frozenset(get_args(AppPage))

BROWSER_PATTERN = r"^(Chrome|Edge|Firefox|Safari|Other)( [0-9]{1,4})?$"

ERROR_KINDS: frozenset[str] = frozenset(
    {
        "Error",
        "TypeError",
        "RangeError",
        "SyntaxError",
        "ReferenceError",
        "EvalError",
        "URIError",
        "AggregateError",
        "AbortError",
        "NetworkError",
        "ChunkLoadError",
        "SecurityError",
        "NotAllowedError",
        "QuotaExceededError",
        "DOMException",
        "UnhandledRejection",
    }
)
"""JS error names stored as-is; any other ``kind`` is stored as ``Error``."""

_INVISIBLE = "\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff"
_CONTROL = "\x00-\x1f\x7f-\x9f"
INVISIBLE_RE = re.compile(f"[{_INVISIBLE}]")
_BAD_SINGLE_LINE_RE = re.compile(f"[{_CONTROL}{_INVISIBLE}]")
_STACK_DROP_RE = re.compile(f"[\x00-\x08\x0b-\x1f\x7f-\x9f{_INVISIBLE}]")
_MESSAGE_SPACE_RE = re.compile(r"[\r\n\t]")
_UUID4_RE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$", re.IGNORECASE)


def check_single_line(value: str) -> str:
    """
    Refuse control, zero-width, and bidi characters in a one-line field.

    Parameters
    ----------
    value : str
        Field value.

    Returns
    -------
    str
        The value.

    Raises
    ------
    ValueError
        When the value holds a forbidden character.
    """
    if _BAD_SINGLE_LINE_RE.search(value):
        msg = "control, zero-width, or bidi characters are not allowed"
        raise ValueError(msg)
    return value


def clean_message(value: str) -> str:
    r"""
    Turn line breaks and tabs into spaces and drop other hidden characters.

    Parameters
    ----------
    value : str
        Raw error message.

    Returns
    -------
    str
        One-line message without control, zero-width, or bidi characters.

    Examples
    --------
    >>> clean_message("a\nb\x00c")
    'a bc'
    """
    return _BAD_SINGLE_LINE_RE.sub("", _MESSAGE_SPACE_RE.sub(" ", value))


def clean_stack(value: str) -> str:
    r"""
    Drop hidden characters from a stack, keeping newlines and tabs.

    Parameters
    ----------
    value : str
        Raw stack trace.

    Returns
    -------
    str
        Stack without control (except ``\n`` and ``\t``), zero-width, or bidi characters.

    Examples
    --------
    >>> clean_stack("a\r\n\tb\u200b")
    'a\n\tb'
    """
    return _STACK_DROP_RE.sub("", value)


def error_kind(value: str) -> str:
    """
    Map an error name to the allowlist.

    Parameters
    ----------
    value : str
        Client error name.

    Returns
    -------
    str
        The name when allowlisted, else ``Error``.

    Examples
    --------
    >>> error_kind("TypeError"), error_kind("john.doe")
    ('TypeError', 'Error')
    """
    return value if value in ERROR_KINDS else "Error"


def parse_client_id(value: object) -> object:
    """
    Accept only a canonical version 4 UUID string (any letter case).

    Parameters
    ----------
    value : object
        Raw ``client_id``.

    Returns
    -------
    object
        Lower-case UUID text for Pydantic to parse.

    Raises
    ------
    ValueError
        When the value is not a hyphenated version 4 UUID with the RFC 4122 variant.
    """
    if isinstance(value, UUID):
        value = str(value)
    if not isinstance(value, str) or not _UUID4_RE.fullmatch(value):
        msg = "client_id must be a version 4 UUID"
        raise ValueError(msg)
    return value.lower()


ClientId = Annotated[
    UUID,
    BeforeValidator(parse_client_id),
    Field(description="Anonymous browser id (UUID version 4)."),
]
BrowserFamily = Annotated[
    str,
    Field(
        pattern=BROWSER_PATTERN, description="Chrome, Edge, Firefox, Safari, or Other, then an optional major version."
    ),
]
