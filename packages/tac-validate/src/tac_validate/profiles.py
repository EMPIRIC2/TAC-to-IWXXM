"""The lint profile id."""

from __future__ import annotations

from typing import Final

from tac_validate.lint_profile_ids import canonical_lint_profile_id

PROFILE_ANNEX3: Final[str] = "annex3"


def normalize_profile(profile: str) -> str:
    """
    Return the lint profile id for ``profile``.

    Raises
    ------
    ValueError
        When ``profile`` is not a supported lint profile.


    Parameters
    ----------
    profile : str
        ``annex3`` or ``ICAO_2025``.

    Returns
    -------
    str
        ``annex3``.

    Examples
    --------
    >>> normalize_profile("ICAO_2025")
    'annex3'
    """
    if canonical_lint_profile_id(profile) != PROFILE_ANNEX3:
        raise ValueError(f"unsupported lint profile {profile!r}; expected one of {[PROFILE_ANNEX3]}")
    return PROFILE_ANNEX3


__all__ = ["PROFILE_ANNEX3", "normalize_profile"]
