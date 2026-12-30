"""Year and month for TAC day-of-month stamps.

Example goldens keep a legacy prefix until a conversion passes ``bulletin_date``.
An operator ``bulletin_date`` is ``YYYY-MM-DD``. When that full date is present,
TAC days that would fall after it in the bulletin month resolve to the previous
month (year wraps on January). A bare ``YYYY-MM`` anchor keeps that month
without previous-month wrap. A TAC day the resolved month does not contain fails
conversion. The message names the day and the month.

[Corpus: product §F6] [Corpus: domain]
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from contextvars import ContextVar, Token
from datetime import UTC, date, datetime
from typing import Any

from metar_shared.tac_calendar import (
    ImpossibleTacDay as SharedImpossibleTacDay,
)
from metar_shared.tac_calendar import (
    fit_year_month as shared_fit_year_month,
)
from metar_shared.tac_calendar import (
    infer_year_month,
    period_end_year_month,
)

_ANCHOR_YM = re.compile(r"\d{4}-\d{2}")
_ANCHOR_YMD = re.compile(r"\d{4}-\d{2}-\d{2}")
_SHORT_DTG = re.compile(r"^(?P<dd>\d{2})/(?P<hh>\d{2})(?P<mi>\d{2})Z$")
_bulletin_anchor: ContextVar[str | None] = ContextVar("tac2iwxxm_bulletin_anchor", default=None)


class ImpossibleTacDay(SharedImpossibleTacDay):
    """The TAC day does not exist in the bulletin month.

    Parameters
    ----------
    message : str
        Names the TAC day and the bulletin month.

    Examples
    --------
    >>> str(ImpossibleTacDay("Day 31 is not a day in June 2023"))
    'Day 31 is not a day in June 2023'
    """


def fit_year_month(year: int, month: int, day: int) -> tuple[int, int]:
    """
    Return the bulletin year and month when ``day`` exists in that month.

    Parameters
    ----------
    year : int
        Bulletin year.

    month : int
        Bulletin month.

    day : int
        Day of month from the TAC.

    Returns
    -------
    tuple[int, int]
        The same year and month when ``day`` is a real date there.

    Raises
    ------
    ValueError
        If ``day`` is outside 1..31 or ``month`` is outside 1..12.
    ImpossibleTacDay
        If ``day`` is not a day of that month.
    """
    try:
        return shared_fit_year_month(year, month, day)
    except SharedImpossibleTacDay as exc:
        raise ImpossibleTacDay(str(exc)) from exc


def anchor_from_bulletin_date(value: str) -> str:
    """
    Return ``YYYY-MM-DD`` from a bulletin date.

    Parameters
    ----------
    value : str
        ``YYYY-MM-DD`` or a longer timestamp with that date prefix.

    Returns
    -------
    str
        Full calendar-date anchor used for no-future month inference.

    Raises
    ------
    ValueError
        If ``value`` is not a calendar date.
    """
    text = value.strip()
    if len(text) >= 10:
        text = text[:10]
    parsed = date.fromisoformat(text)
    return f"{parsed.year:04d}-{parsed.month:02d}-{parsed.day:02d}"


def push_bulletin_anchor(value: str | None) -> Token[str | None]:
    """
    Set the anchor seen by parsers that stamp before the IR is copied.

    Parameters
    ----------
    value : str | None
        ``YYYY-MM-DD``, ``YYYY-MM``, or ``None`` to clear the anchor.

    Returns
    -------
    Token[str | None]
        Token passed to ``pop_bulletin_anchor``.
    """
    return _bulletin_anchor.set(value)


def pop_bulletin_anchor(token: Token[str | None]) -> None:
    """
    Restore the previous bulletin anchor.

    Parameters
    ----------
    token : Token[str | None]
        Token returned by ``push_bulletin_anchor``.
    """
    _bulletin_anchor.reset(token)


def _raw_anchor(ir: Mapping[str, Any]) -> str | None:
    """
    Return a validated ``YYYY-MM`` / ``YYYY-MM-DD`` anchor from IR or context.

    Parameters
    ----------
    ir : Mapping[str, Any]
        Parsed report that may carry ``time_anchor``.

    Returns
    -------
    str | None
        Anchor string, or ``None`` when missing or malformed.
    """
    raw = ir.get("time_anchor")
    if not isinstance(raw, str):
        raw = _bulletin_anchor.get()
    if not isinstance(raw, str):
        return None
    if _ANCHOR_YMD.fullmatch(raw) is not None or _ANCHOR_YM.fullmatch(raw) is not None:
        return raw
    return None


def bulletin_day() -> date | None:
    """
    Return the bulletin date of the running conversion.

    Returns
    -------
    date | None
        The full date, or ``None`` when the caller gave none or only a month.

    Examples
    --------
    >>> token = push_bulletin_anchor("2026-12-15")
    >>> bulletin_day()
    datetime.date(2026, 12, 15)
    >>> pop_bulletin_anchor(token)
    """
    raw = _raw_anchor({})
    if raw is None or _ANCHOR_YMD.fullmatch(raw) is None:
        return None
    return date.fromisoformat(raw)


def resolve_year_month(ir: Mapping[str, Any], day: int) -> tuple[int, int] | None:
    """
    Resolve year and month for a TAC day from the bulletin anchor.

    Parameters
    ----------
    ir : Mapping[str, Any]
        Parsed report. ``time_anchor`` wins over the conversion-scoped anchor.

    day : int
        TAC day of month.

    Returns
    -------
    tuple[int, int] | None
        Year and month, or ``None`` when the caller should keep its example pin.

    Raises
    ------
    ImpossibleTacDay
        If ``day`` is not a day of the resolved month.
    """
    raw = _raw_anchor(ir)
    if raw is None:
        return None
    try:
        if _ANCHOR_YMD.fullmatch(raw) is not None:
            as_of = date.fromisoformat(raw)
            return infer_year_month(int(day), as_of)
        year_text, month_text = raw.split("-")
        return fit_year_month(int(year_text), int(month_text), int(day))
    except SharedImpossibleTacDay as exc:
        raise ImpossibleTacDay(str(exc)) from exc


def short_dtg_to_iso(token: str) -> str | None:
    """
    Resolve an advisory ``DD/HHMMZ`` stamp to an ISO instant.

    Advisory ``DTG`` / ``NXT ADVISORY`` fields normally carry ``YYYYMMDD/HHMMZ``.
    A stamp without the year resolves like METAR / TAF day stamps: the bulletin
    anchor (``bulletin_date``) when the conversion has one, otherwise the current
    UTC date at conversion time. The day may not fall after the anchor, so a
    higher day lands in the previous month.

    Parameters
    ----------
    token : str
        Field text, for example ``"25/1900Z"``. Whitespace is ignored.

    Returns
    -------
    str | None
        ``YYYY-MM-DDTHH:MM:00Z`` or ``None`` when the token is not ``DD/HHMMZ``.

    Raises
    ------
    ImpossibleTacDay
        If the day does not exist in the resolved month.

    Examples
    --------
    >>> token = push_bulletin_anchor("2026-12-07")
    >>> try:
    ...     short_dtg_to_iso("25/1900Z")
    ... finally:
    ...     pop_bulletin_anchor(token)
    '2026-11-25T19:00:00Z'
    """
    m = _SHORT_DTG.match(token.strip().replace(" ", ""))
    if m is None:
        return None
    day = int(m.group("dd"))
    resolved = resolve_year_month({}, day)
    if resolved is None:
        try:
            resolved = infer_year_month(day, datetime.now(UTC).date())
        except SharedImpossibleTacDay as exc:
            raise ImpossibleTacDay(str(exc)) from exc
    year, month = resolved
    return f"{year:04d}-{month:02d}-{day:02d}T{m.group('hh')}:{m.group('mi')}:00Z"


def anchored_prefix(ir: Mapping[str, Any], day: int) -> str | None:
    """
    Return ``YYYY-MM`` when this report has a bulletin anchor.

    Parameters
    ----------
    ir : Mapping[str, Any]
        Parsed report. ``time_anchor`` wins over the conversion-scoped anchor.

    day : int
        TAC day. A day that month does not contain raises ``ImpossibleTacDay``.

    Returns
    -------
    str | None
        Bulletin year-month, or ``None`` when the caller should keep its example pin.

    Raises
    ------
    ImpossibleTacDay
        If ``day`` is not a day of the bulletin month.
    """
    resolved = resolve_year_month(ir, day)
    if resolved is None:
        return None
    year, month = resolved
    return f"{year:04d}-{month:02d}"


def period_end_prefix(
    ir: Mapping[str, Any],
    begin_day: int,
    end_day: int,
    *,
    legacy: str,
) -> str:
    """
    Return ``YYYY-MM`` for a validity end day relative to the begin day.

    Parameters
    ----------
    ir : Mapping[str, Any]
        Parsed report.

    begin_day : int
        Validity begin day from the TAC.

    end_day : int
        Validity end day from the TAC.

    legacy : str
        Example pin when no bulletin anchor is set.

    Returns
    -------
    str
        Year-month for the end stamp.
    """
    begin = resolve_year_month(ir, begin_day)
    if begin is None:
        year_text, month_text = legacy.split("-")
        begin_year, begin_month = int(year_text), int(month_text)
    else:
        begin_year, begin_month = begin
    try:
        year, month = period_end_year_month(begin_year, begin_month, int(begin_day), int(end_day))
    except SharedImpossibleTacDay as exc:
        raise ImpossibleTacDay(str(exc)) from exc
    return f"{year:04d}-{month:02d}"


def iso_stamp(
    ir: Mapping[str, Any],
    day: int,
    hour: int,
    minute: int,
    *,
    legacy: str,
    after_day: int | None = None,
) -> str:
    """
    Build ``YYYY-MM-DDTHH:MM:00Z``.

    Parameters
    ----------
    ir : Mapping[str, Any]
        Parsed report.

    day : int
        TAC day.

    hour : int
        Hour.

    minute : int
        Minute.

    legacy : str
        Example pin such as ``2023-06`` or ``2012-08`` used when no anchor is set.

    after_day : int | None, optional
        When set, treat ``day`` as a period end relative to ``after_day`` so a
        smaller end day rolls into the next month (for example ``3018/0118``).

    Returns
    -------
    str
        UTC timestamp.
    """
    if after_day is not None:
        prefix = period_end_prefix(ir, after_day, day, legacy=legacy)
    else:
        prefix = anchored_prefix(ir, day) or legacy
    return f"{prefix}-{int(day):02d}T{int(hour):02d}:{int(minute):02d}:00Z"
