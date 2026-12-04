"""Bulletin time anchor: operator dates, example pins, no-future inference."""

from __future__ import annotations

import re

import pytest
from tac2iwxxm.time_anchor import (
    ImpossibleTacDay,
    anchor_from_bulletin_date,
    fit_year_month,
    iso_stamp,
    resolve_year_month,
)

from tac2iwxxm import convert


def test_fit_year_month_rejects_a_day_the_month_does_not_contain() -> None:
    with pytest.raises(ImpossibleTacDay, match="Day 31 is not a day in June 2023"):
        fit_year_month(2023, 6, 31)
    assert fit_year_month(2026, 10, 8) == (2026, 10)


def test_fit_year_month_rejects_a_month_outside_1_to_12() -> None:
    with pytest.raises(ValueError, match="calendar month"):
        fit_year_month(2026, 0, 15)


def test_anchor_from_bulletin_date_keeps_the_full_day() -> None:
    assert anchor_from_bulletin_date("20261013") == "2026-10-13"
    assert anchor_from_bulletin_date("2026-12-01T00:00:00Z") == "2026-12-01"


def test_taf_bulletin_date_sets_the_issue_month() -> None:
    result = convert(
        "TAF TNCM 081200Z 0812/0912 14006KT 9999 FEW020=",
        product="TAF",
        bulletin_date="2026-10-13",
    )
    assert result.ok
    assert result.xml is not None
    assert "2026-10-08T12:00:00Z" in result.xml


def test_fit_year_month_rejects_a_day_outside_1_to_31() -> None:
    with pytest.raises(ValueError, match="calendar day"):
        fit_year_month(2026, 10, 32)


def test_resolve_year_month_ignores_malformed_time_anchor() -> None:
    """Non YYYY-MM / YYYY-MM-DD anchors fall through to the example pin."""
    assert resolve_year_month({"time_anchor": "not-a-date"}, 8) is None
    assert resolve_year_month({"time_anchor": "2026"}, 8) is None


def test_period_end_prefix_impossible_day_raises() -> None:
    """End day that does not exist in the resolved month surfaces ImpossibleTacDay."""
    from tac2iwxxm.time_anchor import period_end_prefix

    with pytest.raises(ImpossibleTacDay, match="Day 31"):
        period_end_prefix(
            {"time_anchor": "2025-02-28"},
            begin_day=28,
            end_day=31,
            legacy="2025-02",
        )


def test_iso_stamp_uses_time_anchor_when_present() -> None:
    ir = {"time_anchor": "2026-10", "station": "YUDO"}
    assert iso_stamp(ir, 8, 12, 0, legacy="2012-08") == "2026-10-08T12:00:00Z"


def test_iso_stamp_ymd_anchor_rolls_future_day_to_previous_month() -> None:
    ir = {"time_anchor": "2026-12-01", "station": "SYCJ"}
    assert iso_stamp(ir, 8, 16, 0, legacy="2023-06") == "2026-11-08T16:00:00Z"


def test_iso_stamp_keeps_legacy_prefix_without_an_anchor() -> None:
    assert iso_stamp({"station": "TNCM"}, 8, 12, 0, legacy="2023-06") == "2023-06-08T12:00:00Z"


def test_convert_without_bulletin_date_keeps_the_example_month() -> None:
    result = convert(
        "METAR TNCM 081200Z 14006KT 9999 FEW020 28/24 Q1013=",
        product="METAR",
    )
    assert result.ok
    assert result.xml is not None
    assert "2023-06-08T12:00:00Z" in result.xml
    assert "2026-10-08T12:00:00Z" not in result.xml


def test_convert_bulletin_date_sets_the_issue_month() -> None:
    result = convert(
        "METAR TNCM 081200Z 14006KT 9999 FEW020 28/24 Q1013=",
        product="METAR",
        bulletin_date="2026-10-13",
    )
    assert result.ok
    assert result.xml is not None
    assert "2026-10-08T12:00:00Z" in result.xml


def test_convert_bulletin_date_rejects_an_impossible_day() -> None:
    # as_of 1 Mar + day 31 → previous month February has no day 31.
    result = convert(
        "METAR TNCM 311200Z 14006KT 9999 FEW020 28/24 Q1013=",
        product="METAR",
        bulletin_date="2023-03-01",
    )
    # #1563: product-shaped impossible day quarantines with original TAC.
    assert result.ok is True
    assert result.xml is not None
    assert "translationFailedTAC" in result.xml
    assert result.issues[0].code == "TRANSLATION_FAILED"
    assert result.issues[0].message == "Day 31 is not a day in February 2023"


def test_convert_bulletin_date_impossible_day_preview_still_fails() -> None:
    """Preview mode keeps ok=false stub for ImpossibleTacDay (#1563 coverage)."""
    result = convert(
        "METAR TNCM 311200Z 14006KT 9999 FEW020 28/24 Q1013=",
        product="METAR",
        bulletin_date="2023-03-01",
        preview=True,
    )
    assert result.ok is False
    assert result.issues[0].code == "IMPOSSIBLE_TAC_DAY"
    assert result.issues[0].message == "Day 31 is not a day in February 2023"


def test_convert_bare_month_anchor_still_rejects_impossible_june_day() -> None:
    """YYYY-MM anchors do not previous-month-wrap (explicit month kept)."""
    ir = {"time_anchor": "2023-06", "station": "TNCM"}
    with pytest.raises(ImpossibleTacDay, match="Day 31 is not a day in June 2023"):
        iso_stamp(ir, 31, 12, 0, legacy="2023-06")


def test_convert_rejects_a_bulletin_date_that_is_not_a_date() -> None:
    result = convert(
        "METAR TNCM 081200Z 14006KT 9999 FEW020 28/24 Q1013=",
        product="METAR",
        bulletin_date="not-a-date",
    )
    assert result.ok is False
    assert result.issues[0].code == "INVALID_BULLETIN_DATE"


def test_sigmet_bulletin_date_replaces_the_2012_example_year() -> None:
    tac = (
        "SYGC SIGMET 1 VALID 081200/081600 SYCJ-\n"
        "SYCJ GEORGETOWN FIR EMBD TS OBS AT 1200Z WI N0630 E05800 - "
        "N0700 E05900 - N0600 E05930 - N0630 E05800 TOP FL310 MOV NW 15KT INTSF="
    )
    result = convert(tac, product="SIGMET", bulletin_date="2026-10-13")
    assert result.ok
    assert result.xml is not None
    assert "2012-08" not in result.xml
    assert "2026-10-08T12:00:00Z" in result.xml


@pytest.mark.parametrize(
    ("bulletin_date", "tac", "product", "must_include", "must_exclude"),
    [
        (
            "2026-12-15",
            "METAR SYCJ 081600Z 09010KT 9999 FEW018 33/24 Q1013=",
            "METAR",
            ["2026-12-08T16:00:00Z"],
            ["2026-11-08"],
        ),
        (
            "2026-12-01",
            "METAR SYCJ 081600Z 09010KT 9999 FEW018 33/24 Q1013=",
            "METAR",
            ["2026-11-08T16:00:00Z"],
            ["2026-12-08"],
        ),
        (
            "2026-01-01",
            "METAR SYCJ 311200Z 09010KT 9999 FEW018 33/24 Q1013=",
            "METAR",
            ["2025-12-31T12:00:00Z"],
            ["2026-01-31", "2026-12-31"],
        ),
        (
            "2026-12-01",
            "TAF MZBZ 081500Z 0818/0918 12008KT 9999 SCT024=",
            "TAF",
            ["2026-11-08T15:00:00Z", "2026-11-08T18:00:00Z", "2026-11-09T18:00:00Z"],
            ["2026-12-08", "2026-12-09"],
        ),
        (
            "2026-09-30",
            "TAF MZBZ 301500Z 3018/0118 11007KT 9999 SCT023=",
            "TAF",
            ["2026-09-30T15:00:00Z", "2026-09-30T18:00:00Z", "2026-10-01T18:00:00Z"],
            ["2026-09-01T18:00:00Z"],
        ),
        (
            "2026-10-13",
            "METAR TNCM 081200Z 14006KT 9999 FEW020 28/24 Q1013=",
            "METAR",
            ["2026-10-08T12:00:00Z"],
            ["2026-09-08"],
        ),
    ],
)
def test_convert_inferred_month_success_failure_matrix(
    bulletin_date: str,
    tac: str,
    product: str,
    must_include: list[str],
    must_exclude: list[str],
) -> None:
    result = convert(tac, product=product, bulletin_date=bulletin_date)
    assert result.ok
    assert result.xml is not None
    for stamp in must_include:
        assert stamp in result.xml
    for stamp in must_exclude:
        assert stamp not in result.xml
    # Issue / observation stamps must not be after the bulletin as-of date.
    as_of = bulletin_date[:10]
    for stamp in re.findall(r"(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}:\d{2}Z", result.xml):
        # Validity *end* may land on/after as_of; only flag far-future same-month days
        # that match the TAC begin/issue day when as_of is early in the month.
        if stamp > as_of and stamp[8:10] > as_of[8:10] and stamp[:7] == as_of[:7]:
            pytest.fail(f"future same-month stamp {stamp} after as_of {as_of}")
