"""Unit matrix for TAC day → year/month inference.

[Corpus: tests] [Corpus: domain]
"""

from __future__ import annotations

from datetime import date

import pytest

from metar_shared.tac_calendar import (
    ImpossibleTacDay,
    fit_year_month,
    infer_year_month,
    period_end_year_month,
)


@pytest.mark.parametrize(
    ("as_of", "day", "expected"),
    [
        # Mid-month same month
        (date(2026, 12, 15), 8, (2026, 12)),
        (date(2026, 12, 15), 15, (2026, 12)),
        # Day after today → previous month
        (date(2026, 12, 1), 8, (2026, 11)),
        (date(2026, 10, 13), 20, (2026, 9)),
        # Jan 1 with day 31 → Dec prior year
        (date(2026, 1, 1), 31, (2025, 12)),
        (date(2026, 1, 1), 15, (2025, 12)),
        # Leap / edge
        (date(2024, 3, 1), 29, (2024, 2)),
        (date(2024, 2, 29), 28, (2024, 2)),
        (date(2026, 5, 31), 31, (2026, 5)),
    ],
)
def test_infer_year_month_success_matrix(
    as_of: date, day: int, expected: tuple[int, int]
) -> None:
    assert infer_year_month(day, as_of) == expected


@pytest.mark.parametrize(
    ("as_of", "day"),
    [
        (date(2025, 3, 1), 29),  # non-leap February
        (date(2026, 3, 1), 31),  # February has no 31
        (date(2026, 5, 1), 31),  # April has no 31
    ],
)
def test_infer_year_month_impossible_previous_month(as_of: date, day: int) -> None:
    with pytest.raises(ImpossibleTacDay):
        infer_year_month(day, as_of)


def test_fit_year_month_keeps_explicit_month_without_as_of_wrap() -> None:
    """Bare YYYY-MM path must not rewrite an explicit month."""
    assert fit_year_month(2026, 10, 8) == (2026, 10)
    assert fit_year_month(2023, 6, 8) == (2023, 6)


@pytest.mark.parametrize("day", [0, 32, -1])
def test_fit_year_month_rejects_out_of_range_day(day: int) -> None:
    with pytest.raises(ValueError, match="TAC day"):
        fit_year_month(2026, 10, day)


@pytest.mark.parametrize("month", [0, 13, -1])
def test_fit_year_month_rejects_out_of_range_month(month: int) -> None:
    with pytest.raises(ValueError, match="TAC month"):
        fit_year_month(2026, month, 8)


@pytest.mark.parametrize(
    ("begin_y", "begin_m", "begin_d", "end_d", "expected"),
    [
        (2026, 9, 30, 1, (2026, 10)),
        (2026, 11, 30, 1, (2026, 12)),
        (2026, 12, 30, 1, (2027, 1)),
        (2026, 11, 8, 9, (2026, 11)),
    ],
)
def test_period_end_year_month_matrix(
    begin_y: int,
    begin_m: int,
    begin_d: int,
    end_d: int,
    expected: tuple[int, int],
) -> None:
    assert period_end_year_month(begin_y, begin_m, begin_d, end_d) == expected
