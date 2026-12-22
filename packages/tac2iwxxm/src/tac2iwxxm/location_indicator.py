"""ICAO location indicator of an aerodrome.

[Corpus: product §F6] [Corpus: domain]
"""

from __future__ import annotations


def location_indicator_xml(station: str) -> str:
    """
    Return ``aixm:locationIndicatorICAO``, or nothing when the station has no such indicator.

    An ICAO indicator has letters only. A national identifier such as ``K05U`` is not one, and
    the schema rejects it there. ``aixm:designator`` holds it.

    Parameters
    ----------
    station : str
        Station identifier of the report.

    Returns
    -------
    str
        The element after a line break, or an empty string.

    Examples
    --------
    >>> location_indicator_xml("KJFK").strip()
    '<aixm:locationIndicatorICAO>KJFK</aixm:locationIndicatorICAO>'
    >>> location_indicator_xml("K05U")
    ''
    """
    if not station.isalpha():
        return ""
    return f"\n          <aixm:locationIndicatorICAO>{station}</aixm:locationIndicatorICAO>"
