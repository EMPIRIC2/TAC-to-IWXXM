"""Look up one airport name in the airport list that ships with the app.

Every decode, and every conversion, asks for the names of the stations in the
report. The answer must come from memory: a request to another server here stops
the whole API copy until that server answers (D-051).

[Corpus: product §F3] [Corpus: product §F9]
"""

from __future__ import annotations

from src.schemas.airport import get_airport_validator


def lookup_airport_name(icao: str) -> str | None:
    """
    Return the name of an airport, or None when the list does not have it.

    Parameters
    ----------
    icao :
        Station location indicator from the TAC report.

    Returns
    -------
    str | None
        Airport name.
    """
    airport = get_airport_validator().get_airport(icao.strip())
    return airport.name if airport else None
