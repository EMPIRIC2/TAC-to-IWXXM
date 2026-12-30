"""OurAirports coordinate lookup from the files that ship with this package.

3-letter ids are read from ``navaids.csv``. 4-letter ids are read from
``airports.csv`` column ``ident``. A miss or an ambiguous ident is
``SourceUnavailable``. A lookup never opens a connection.

Public import paths stay on this module; implementations live in
``sources``, ``csv_index``, and ``models``.
"""

from __future__ import annotations

import os
from typing import cast

from reference_lookup.csv_index import index_csv
from reference_lookup.exceptions import SourceUnavailable
from reference_lookup.sources import (
    CoordinateSource,
    CsvCoordinateSource,
    ShippedSource,
    UnavailableSource,
    shipped_index,
)

# Compatibility aliases for private helpers used by existing tests.
_index = index_csv
_Unavailable = UnavailableSource

_override: CoordinateSource | None = None
_override_set = False
_UNAVAILABLE = UnavailableSource()
_SHIPPED = ShippedSource()


def set_coordinate_source(source: CoordinateSource | None) -> None:
    """
    Install a lookup source, or clear it when ``source`` is ``None``.

    Parameters
    ----------
    source : CoordinateSource | None
        Injected source, or ``None`` to clear it.
    """
    global _override, _override_set
    _override = source
    _override_set = source is not None


def current_source() -> CoordinateSource:
    """
    Return the injected source, a closed source under pytest, or the shipped source.

    Returns
    -------
    CoordinateSource
        The source ``lookup_coordinate`` will call.
    """
    if _override_set:
        return cast(CoordinateSource, _override)
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return _UNAVAILABLE
    return _SHIPPED


def lookup_coordinate(ident: str) -> tuple[float, float]:
    """
    Resolve ``ident`` to ``(lat, lon)`` in decimal degrees.

    Parameters
    ----------
    ident : str
        A 3-letter navaid id or a 4-letter ICAO location indicator.

    Returns
    -------
    tuple[float, float]
        North and east positive.

    Raises
    ------
    SourceUnavailable
        When the source misses, is ambiguous, or fails.
    """
    try:
        return current_source().lookup(ident)
    except SourceUnavailable:
        raise
    except Exception as exc:
        raise SourceUnavailable(ident) from exc


__all__ = [
    "CoordinateSource",
    "CsvCoordinateSource",
    "ShippedSource",
    "SourceUnavailable",
    "UnavailableSource",
    "current_source",
    "lookup_coordinate",
    "set_coordinate_source",
    "shipped_index",
]
