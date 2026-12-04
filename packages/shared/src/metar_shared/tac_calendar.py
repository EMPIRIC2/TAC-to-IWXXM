"""Infer calendar year/month for TAC day-of-month groups.

TAC clocks carry day, hour, and minute only (``ddhhmmZ``, ``ddhh/ddhh``).
When the operator (or API default) supplies an as-of calendar date and the TAC
day would fall after that date in the as-of month, use the previous month
(and the previous year when wrapping from January). Never invent a future
issue or valid-from day for these inferred stamps.

A bare ``YYYY-MM`` anchor (no day) keeps that month without previous-month
wrap so example pins and older callers stay stable.

[Corpus: domain] [Corpus: product §F6]
"""

from __future__ import annotations

import calendar
from datetime import date


class ImpossibleTacDay(Exception):
    """The TAC day does not exist in the resolved month.

    Parameters
    ----------
    message:
        Names the TAC day and the resolved month.
    """


def fit_year_month(year: int, month: int, day: int) -> tuple[int, int]:
    """
    Return ``(year, month)`` when ``day`` exists in that month.

    Parameters
    ----------
    year:
        Calendar year.
    month:
        Calendar month (1..12).
    day:
        Day of month from the TAC (1..31).

    Returns
    -------
    tuple[int, int]
        The same year and month.

    Raises
    ------
    ValueError
        If ``day`` or ``month`` is out of range.
    ImpossibleTacDay
        If ``day`` is not a day of that month.
    """
    if day < 1 or day > 31:
        raise ValueError(f"TAC day {day} is not a calendar day")
    if month < 1 or month > 12:
        raise ValueError(f"TAC month {month} is not a calendar month")
    try:
        date(year, month, day)
    except ValueError as exc:
        raise ImpossibleTacDay(
            f"Day {day} is not a day in {calendar.month_name[month]} {year}"
        ) from exc
    return year, month


def previous_month(year: int, month: int) -> tuple[int, int]:
    """
    Return the calendar month before ``(year, month)``.

    Parameters
    ----------
    year:
        Calendar year.
    month:
        Calendar month (1..12).

    Returns
    -------
    tuple[int, int]
        Previous year and month (December of the prior year when ``month`` is 1).
    """
    if month <= 1:
        return year - 1, 12
    return year, month - 1


def next_month(year: int, month: int) -> tuple[int, int]:
    """
    Return the calendar month after ``(year, month)``.

    Parameters
    ----------
    year:
        Calendar year.
    month:
        Calendar month (1..12).

    Returns
    -------
    tuple[int, int]
        Next year and month (January of the next year when ``month`` is 12).
    """
    if month >= 12:
        return year + 1, 1
    return year, month + 1


def infer_year_month(day: int, as_of: date) -> tuple[int, int]:
    """
    Infer year and month for a TAC day so the date is not after ``as_of``.

    Parameters
    ----------
    day:
        Day of month from the TAC (1..31).
    as_of:
        Reference calendar date (bulletin date or current UTC date).

    Returns
    -------
    tuple[int, int]
        Year and month for ``day``.

    Raises
    ------
    ValueError
        If ``day`` is out of range.
    ImpossibleTacDay
        If ``day`` does not exist in the chosen month (for example day 31
        when the previous month is February).

    Notes
    -----
    Pass examples (as_of → day → result):

    * 2026-12-15 + day 8 → 2026-12 (same month; day not after as_of)
    * 2026-12-01 + day 8 → 2026-11 (day would be in the future)
    * 2026-01-01 + day 31 → 2025-12 (January wrap + December has 31)
    * 2025-03-01 + day 29 → ImpossibleTacDay (non-leap February)

    Fail / keep-explicit examples:

    * Full ISO issue times already on the IR (VAA/TCA DTG) are not passed
      through this helper and must not be rewritten.
    * A bare ``YYYY-MM`` anchor without a day does not call this helper.
    """
    year, month = as_of.year, as_of.month
    if day > as_of.day:
        year, month = previous_month(year, month)
    return fit_year_month(year, month, day)


def period_end_year_month(
    begin_year: int,
    begin_month: int,
    begin_day: int,
    end_day: int,
) -> tuple[int, int]:
    """
    Resolve year/month for a validity end day relative to the begin day.

    When ``end_day`` is less than ``begin_day`` (for example ``3018/0118``),
    the end falls in the month after the begin month.

    Parameters
    ----------
    begin_year:
        Year already resolved for the begin day.
    begin_month:
        Month already resolved for the begin day.
    begin_day:
        Begin day of month from the TAC.
    end_day:
        End day of month from the TAC.

    Returns
    -------
    tuple[int, int]
        Year and month for ``end_day``.

    Raises
    ------
    ImpossibleTacDay
        If ``end_day`` is not a day of the resolved month.
    """
    year, month = begin_year, begin_month
    if end_day < begin_day:
        year, month = next_month(year, month)
    return fit_year_month(year, month, end_day)
