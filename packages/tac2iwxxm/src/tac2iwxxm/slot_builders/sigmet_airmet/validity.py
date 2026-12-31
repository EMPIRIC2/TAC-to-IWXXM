"""Read the period of validity."""

from __future__ import annotations


def parse_valid(token: str) -> tuple[int, int, int]:
    """
    Read a time group.

    Parameters
    ----------
    token : str
        Day, hour and minute, such as ``301200``.

    Returns
    -------
    tuple[int, int, int]
        Day, hour and minute.

    Examples
    --------
    >>> parse_valid("301200")
    (30, 12, 0)
    """
    return int(token[0:2]), int(token[2:4]), int(token[4:6])


def require_ordered_valid_period(
    from_day: int,
    from_hour: int,
    from_minute: int,
    to_day: int,
    to_hour: int,
    to_minute: int,
    *,
    product: str,
) -> None:
    """
    Reject same-day VALID groups whose end is not after begin.

    Day-of-month wrap (for example ``312200/010200``) stays allowed. Same-day
    inverted or zero-length periods fail closed.

    Parameters
    ----------
    from_day, from_hour, from_minute : int
        VALID begin group.
    to_day, to_hour, to_minute : int
        VALID end group.
    product : str
        ``SIGMET`` or ``AIRMET`` for the error message.
    """
    if from_day == to_day and (to_hour, to_minute) <= (from_hour, from_minute):
        raise ValueError(f"{product} valid period end must be after begin")


def parse_until_token(until: str, *, issue_day: int | None = None) -> tuple[int, int, int]:
    """
    Read the time after ``UNTIL``, with or without a day.

    Parameters
    ----------
    until : str
        ``DDHHMM`` or ``HHMM``.
    issue_day : int | None, optional
        Day of issue, for a time without a day. Without it the day is 9.

    Returns
    -------
    tuple[int, int, int]
        Day, hour and minute.

    Examples
    --------
    >>> parse_until_token("301200"), parse_until_token("1200", issue_day=30)
    ((30, 12, 0), (30, 12, 0))
    """
    if len(until) >= 6:
        return int(until[0:2]), int(until[2:4]), int(until[4:6])
    hour = int(until[0:2])
    minute = int(until[2:4])
    return issue_day if issue_day is not None else 9, hour, minute


__all__ = ["parse_until_token", "parse_valid", "require_ordered_valid_period"]
