"""Change US units into ICAO units."""

from __future__ import annotations


def celsius(token: str) -> int:
    """
    Read a temperature group.

    Parameters
    ----------
    token : str
        Group such as ``M05``.

    Returns
    -------
    int
        Degrees Celsius.

    Examples
    --------
    >>> celsius("M05")
    -5
    """
    if token.startswith("M"):
        return -int(token[1:])
    return int(token)


def inhg_to_hpa(alt_token: str) -> float:
    """
    Change an altimeter setting to hectopascals.

    Parameters
    ----------
    alt_token : str
        Hundredths of an inch of mercury, as in ``A2992`` without the letter.

    Returns
    -------
    float
        Hectopascals with one decimal.

    Examples
    --------
    >>> inhg_to_hpa("2992")
    1013.2
    """
    inhg = int(alt_token) / 100.0
    return round(inhg * 33.8639, 1)


def _divide_fraction(frac: str) -> float:
    """
    Internal helper ``_divide_fraction``.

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


def parse_statute_mile_fraction(token: str) -> float:
    """
    Read a number of statute miles.

    Parameters
    ----------
    token : str
        Number such as ``10``, ``1/2`` or ``1 1/2``.

    Returns
    -------
    float
        Statute miles.

    Examples
    --------
    >>> parse_statute_mile_fraction("1 1/2")
    1.5
    """
    parts = token.split()
    if len(parts) == 2 and "/" in parts[1]:
        return float(int(parts[0])) + _divide_fraction(parts[1])
    if len(parts) == 1 and "/" in parts[0]:
        return _divide_fraction(parts[0])
    return float(int(parts[0]))


__all__ = ["celsius", "inhg_to_hpa", "parse_statute_mile_fraction"]
