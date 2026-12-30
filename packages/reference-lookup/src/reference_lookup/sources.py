"""Coordinate source implementations (CSV text and the shipped OurAirports files)."""

from __future__ import annotations

from functools import cache
from pathlib import Path
from typing import Protocol

from reference_lookup.csv_index import index_csv
from reference_lookup.exceptions import SourceUnavailable
from reference_lookup.models import IdentIndex

_DATA = Path(__file__).resolve().parent / "data"


class CoordinateSource(Protocol):
    """Something that returns one latitude and longitude for an id."""

    def lookup(self, ident: str) -> tuple[float, float]:
        """
        Return ``(lat, lon)`` or raise ``SourceUnavailable``.

        Parameters
        ----------
        ident : str
            3-letter navaid id or 4-letter ICAO indicator.

        Returns
        -------
        tuple[float, float]
            Latitude and longitude in decimal degrees.
        """
        ...


class UnavailableSource:
    """
    Closed source used while pytest is running.

    Attributes
    ----------
    lookup :
        Method that raises ``SourceUnavailable`` for every ident.
    """

    def lookup(self, ident: str) -> tuple[float, float]:
        """
        Refuse every id.

        Parameters
        ----------
        ident : str
            Requested identifier.

        Returns
        -------
        tuple[float, float]
            Never returns.

        Raises
        ------
        SourceUnavailable
            Always.
        """
        raise SourceUnavailable(ident)


class CsvCoordinateSource:
    """
    Coordinate maps built from OurAirports CSV text.

    Attributes
    ----------
    _navaids :
        3-letter ident to coordinate rows.
    _airports :
        4-letter ident to coordinate rows.
    """

    def __init__(self, navaids_csv: str, airports_csv: str) -> None:
        """
        Index navaid and airport rows.

        Parameters
        ----------
        navaids_csv : str
            CSV text with an ``ident`` column.

        airports_csv : str
            CSV text with an ``ident`` column.
        """
        self._navaids: IdentIndex = index_csv(navaids_csv)
        self._airports: IdentIndex = index_csv(airports_csv)

    def lookup(self, ident: str) -> tuple[float, float]:
        """
        Return the one coordinate for ``ident``.

        Parameters
        ----------
        ident : str
            3-letter navaid id or 4-letter ICAO indicator.

        Returns
        -------
        tuple[float, float]
            Latitude and longitude in decimal degrees.
        """
        key, name = _key_and_file(ident)
        return _only_point(self._navaids if name == "navaids" else self._airports, key)


class ShippedSource:
    """
    The OurAirports locations that ship with this package. It opens no connection.

    ``scripts/utilities/update_reference_locations.py`` refreshes the files.

    Attributes
    ----------
    lookup :
        Method that returns the one coordinate of an ident.
    """

    def lookup(self, ident: str) -> tuple[float, float]:
        """
        Return the one coordinate for ``ident``.

        Parameters
        ----------
        ident : str
            3-letter navaid id or 4-letter ICAO indicator.

        Returns
        -------
        tuple[float, float]
            Latitude and longitude in decimal degrees.
        """
        key, name = _key_and_file(ident)
        return _only_point(shipped_index(name), key)


@cache
def shipped_index(name: str) -> IdentIndex:
    """
    Read one shipped file on its first use.

    Parameters
    ----------
    name : str
        ``navaids`` or ``airports``.

    Returns
    -------
    IdentIndex
        Coordinates by ident.
    """
    return index_csv((_DATA / f"{name}.csv").read_text(encoding="utf-8"))


def _key_and_file(ident: str) -> tuple[str, str]:
    """
    Tell which file holds an ident.

    Parameters
    ----------
    ident : str
        Requested identifier.

    Returns
    -------
    tuple[str, str]
        Ident in upper case, and ``navaids`` or ``airports``.

    Raises
    ------
    SourceUnavailable
        When the ident is neither a 3-letter nor a 4-character id.
    """
    key = ident.strip().upper()
    if len(key) == 3 and key.isalpha():
        return key, "navaids"
    if len(key) == 4 and key.isalnum():
        return key, "airports"
    raise SourceUnavailable(key)


def _only_point(index: IdentIndex, key: str) -> tuple[float, float]:
    """
    Return the only coordinate of an ident.

    Parameters
    ----------
    index : IdentIndex
        Coordinates by ident.
    key : str
        Ident in upper case.

    Returns
    -------
    tuple[float, float]
        Latitude and longitude in decimal degrees.

    Raises
    ------
    SourceUnavailable
        When the ident is missing or has more than one coordinate.
    """
    point = index.unique_point(key)
    if point is None:
        raise SourceUnavailable(key)
    return point.as_tuple()
