"""Accept a recent-weather code, including bare showers."""

from __future__ import annotations

from tac2iwxxm.weather_codes import RECENT_WEATHER_CODES


def accept_recent_code(code: str) -> str | None:
    """
    Return ``code`` when it is recent weather, including bare ``SH``.

    Parameters
    ----------
    code : str
        The token after the ``RE`` prefix. ``//`` was not observed.

    Returns
    -------
    str | None
        The same code, or ``None`` when it is not recent weather. ``SH`` stays ``SH``.

    Examples
    --------
    >>> accept_recent_code("SH")
    'SH'
    >>> accept_recent_code("FOO") is None
    True
    """
    if code in {"SH", "//"} or code in RECENT_WEATHER_CODES:
        return code
    return None
