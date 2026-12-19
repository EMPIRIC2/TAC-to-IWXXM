"""Request and response models for station report schedules (FR-094).

[Corpus: api] [Corpus: fr FR-094]
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StrictInt, field_validator, model_validator

MAX_RANGES = 4
HOURS_PER_DAY = 24


def _covered_hours(ranges: list[tuple[int, int]]) -> int:
    """
    Check the ranges and count the hours they cover.

    Parameters
    ----------
    ranges : list[tuple[int, int]]
        Inclusive UTC hour ranges.

    Returns
    -------
    int
        Hours covered.

    Raises
    ------
    ValueError
        When a range is out of bounds or two ranges overlap or repeat.
    """
    covered: set[int] = set()
    for start, end in ranges:
        if not 0 <= start <= end <= HOURS_PER_DAY - 1:
            raise ValueError("each range must be [start, end] with 0 <= start <= end <= 23")
        hours = set(range(start, end + 1))
        if covered & hours:
            raise ValueError("hour ranges must not overlap or repeat")
        covered |= hours
    return len(covered)


class ScheduleWriteRequest(BaseModel):
    """
    Body of ``PATCH /station-health/schedules/{icao}``.

    Attributes
    ----------
    metar_interval_minutes : Literal[30, 60]
        METAR interval.
    operating : Literal["F", "P"]
        ``F`` 24 hours, ``P`` part of the day.
    operating_hours_utc : list[tuple[int, int]] | None
        Inclusive UTC hour ranges; required for ``P``, not allowed for ``F``.
    taf_type_hours : Literal[9, 24, 30] | None
        Routine TAF validity, or ``None`` when the station issues no TAF.
    """

    model_config = ConfigDict(extra="forbid")

    metar_interval_minutes: Literal[30, 60]
    operating: Literal["F", "P"]
    operating_hours_utc: list[tuple[StrictInt, StrictInt]] | None = Field(default=None, max_length=MAX_RANGES)
    taf_type_hours: Literal[9, 24, 30] | None = None

    @field_validator("metar_interval_minutes", "taf_type_hours", mode="before")
    @classmethod
    def _whole_number(cls, value: object) -> object:
        """
        Refuse booleans, strings and floats for the integer fields.

        Parameters
        ----------
        value : object
            Raw value.

        Returns
        -------
        object
            ``value`` unchanged.

        Raises
        ------
        ValueError
            When the value is not ``None`` or a whole number.
        """
        if value is not None and type(value) is not int:
            raise ValueError("Use a whole number.")
        return value

    @model_validator(mode="after")
    def _check_hours(self) -> ScheduleWriteRequest:
        """
        Check the hour ranges against ``operating``.

        Returns
        -------
        ScheduleWriteRequest
            The validated model.

        Raises
        ------
        ValueError
            When ranges are missing for ``P``, given for ``F``, out of range,
            overlapping, or cover all 24 hours (that is ``F``).
        """
        ranges = self.operating_hours_utc
        if self.operating == "F":
            if ranges is not None:
                raise ValueError("operating_hours_utc is not allowed when operating is F")
            return self
        if not ranges:
            raise ValueError("operating_hours_utc is required when operating is P")
        if _covered_hours(ranges) == HOURS_PER_DAY:
            raise ValueError("ranges cover all 24 hours: use operating F")
        return self


class ScheduleModel(BaseModel):
    """
    One station schedule.

    Attributes
    ----------
    icao : str
        Station ICAO.
    metar_interval_minutes : int
        30 or 60.
    operating : str
        ``F`` or ``P``.
    operating_hours_utc : list[list[int]] | None
        Hour ranges for ``P``.
    taf_type_hours : int | None
        9, 24, 30 or ``None``.
    source : Literal["operator", "registry"]
        ``operator`` when set in the app, ``registry`` from the file registry.
    updated_at : str | None
        Last write, ISO 8601 UTC (operator schedules only).
    set_by_me : bool
        True when the caller set it last (False for guests).
    """

    icao: str
    metar_interval_minutes: int
    operating: str
    operating_hours_utc: list[list[int]] | None
    taf_type_hours: int | None
    source: Literal["operator", "registry"]
    updated_at: str | None
    set_by_me: bool


class ScheduleListResponse(BaseModel):
    """
    Schedule list.

    Attributes
    ----------
    schedules : list[ScheduleModel]
        Schedules ordered by ICAO.
    """

    schedules: list[ScheduleModel]


__all__ = ["MAX_RANGES", "ScheduleListResponse", "ScheduleModel", "ScheduleWriteRequest"]
