"""Split part body (exec'd into package namespace)."""

from __future__ import annotations


def _celsius(token: str) -> int:
    """
    Internal helper ``_celsius``.

    Parameters
    ----------
    token : str
        Argument ``token``.

    Returns
    -------
    int
        Return value.
    """
    if token.startswith("M"):
        return -int(token[1:])
    return int(token)


def _inhg_to_hpa(alt_token: str) -> float:
    """
    Internal helper ``_inhg_to_hpa``.

    Parameters
    ----------
    alt_token : str
        Argument ``alt_token``.

    Returns
    -------
    float
        Return value.
    """
    inhg = int(alt_token) / 100.0
    return round(inhg * 33.8639, 1)


def _frac_to_inches(frac: str) -> float:
    """
    Internal helper ``_frac_to_inches``.

    Parameters
    ----------
    frac : str
        Argument ``frac``.

    Returns
    -------
    float
        Return value.
    """
    num_s, den_s = frac.split("/", 1)
    return int(num_s) / float(int(den_s))


def _parse_sm_fraction(token: str) -> float:
    """
    Internal helper ``_parse_sm_fraction``.

    Parameters
    ----------
    token : str
        Argument ``token``.

    Returns
    -------
    float
        Return value.
    """
    parts = token.split()
    if len(parts) == 2 and "/" in parts[1]:
        return float(int(parts[0])) + _frac_to_inches(parts[1])
    if len(parts) == 1 and "/" in parts[0]:
        return _frac_to_inches(parts[0])
    return float(int(parts[0]))


def parse_statute_mile_fraction(token: str) -> float:
    """
    Parse a statute-mile token with the existing fraction parser.

    Parameters
    ----------
    token : str
        Miles without the ``SM`` suffix. ``1 1/2`` is one and a half.

    Returns
    -------
    float
        Statute miles.

    Examples
    --------
    >>> parse_statute_mile_fraction("1 1/2")
    1.5
    >>> parse_statute_mile_fraction("10")
    10.0
    """
    return _parse_sm_fraction(token)
