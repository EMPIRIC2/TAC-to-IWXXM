"""Rules for values that cannot exist, and for values outside the usual range.

An impossible value is an error, an unusual one is a warning. Each finding
marks the value itself. [Corpus: product §F15]
"""

from __future__ import annotations

from tac_validate.models import Issue
from tac_validate.value_bounds.advisories import check_advisory
from tac_validate.value_bounds.aerodrome import check_aerodrome, check_surface_wind
from tac_validate.value_bounds.areas import check_areas
from tac_validate.value_bounds.listed import check_listed_values
from tac_validate.value_bounds.spans import Part, report_parts
from tac_validate.value_bounds.times import check_advisory_times, check_taf_times, check_warning_times

_AERODROME = frozenset({"METAR", "SPECI", "TAF"})
_WARNING = frozenset({"SIGMET", "AIRMET"})


def _check_part(part: Part, product: str) -> list[Issue]:
    """
    Check the values of one report.

    Parameters
    ----------
    part : Part
        Report text and its place.
    product : str
        TAC product in upper case.

    Returns
    -------
    list[Issue]
        Findings.
    """
    if product in _AERODROME:
        return check_taf_times(part, product) + check_aerodrome(part, product)
    if product in _WARNING:
        return [
            *check_warning_times(part),
            *check_areas(part, product),
            *check_surface_wind(part),
            *check_listed_values(part, product),
        ]
    return check_advisory_times(part) + check_areas(part, product) + check_advisory(part)


def check_value_bounds(tac_text: str, product: str) -> list[Issue]:
    """
    Find impossible and unusual values in a TAC text.

    Parameters
    ----------
    tac_text : str
        One report, or several that each end with ``=``.
    product : str
        TAC product in upper case.

    Returns
    -------
    list[Issue]
        Findings in report order.

    Examples
    --------
    >>> [i.code for i in check_value_bounds("METAR TTPP 241200Z 36112KT 9999 29/24 Q1013=", "METAR")]
    ['WIND_DIRECTION_IMPOSSIBLE']
    """
    found = [issue for part in report_parts(tac_text, product) for issue in _check_part(part, product)]
    return sorted(found, key=lambda issue: (issue.start or 0, issue.end or 0))


__all__ = ["check_value_bounds"]
