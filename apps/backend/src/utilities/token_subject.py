"""Check the ``sub`` claim of a verified token [Corpus: api] [Corpus: tech-spec TR-13..TR-16].

A validly signed token can still carry a ``sub`` that is not safe to store
or compare: control characters (NUL), lone surrogates, format characters
or a very long text. The Beta page routes share this one check.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Final

from fastapi import HTTPException, status

MAX_SUBJECT: Final[int] = 128
SIGN_IN_AGAIN: Final[str] = "Sign in again."


def token_subject(claims: Mapping[str, object] | None) -> str | None:
    """Return the token's user id, ``None`` when there is none, or raise 401.

    Parameters
    ----------
    claims : Mapping[str, object] | None
        Verified claims, or ``None`` for a guest.

    Returns
    -------
    str | None
        ``sub``, or ``None`` when there are no claims or ``sub`` is empty.

    Raises
    ------
    HTTPException
        401 when ``sub`` is not text, is longer than 128 characters, or holds
        a character that is not printable.
    """
    if claims is None:
        return None
    sub = claims.get("sub")
    if sub is None or sub == "":
        return None
    if not isinstance(sub, str) or len(sub) > MAX_SUBJECT or not sub.isprintable():
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=SIGN_IN_AGAIN)
    return sub


__all__ = ["MAX_SUBJECT", "SIGN_IN_AGAIN", "token_subject"]
