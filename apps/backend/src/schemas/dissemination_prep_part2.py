"""Draft bulletin schemas for dissemination preparation (FR-096) [Corpus: api].

A draft holds the reports, the format, the heading, the channel and the
recipient. A draft is never sent: sending is not connected. EDIS takes TAC
only, so the router rejects EDIS with IWXXM [Corpus: dissemination-posture §1, §3].
"""

from __future__ import annotations

import re
from typing import Final, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from .dissemination_prep import ReportIn
from .text_rules import line_text

TOPIC_RE: Final[re.Pattern[str]] = re.compile(
    r"^origin/a/wis2/[a-z0-9]{1,64}(?:-[a-z0-9]{1,64}){0,31}/data/recommended/weather/aviation/(?:metar|taf)$"
)
_DAY_HOUR_MINUTE: Final[str] = r"^(?:0[1-9]|[12][0-9]|3[01])(?:[01][0-9]|2[0-3])[0-5][0-9]$"

HeadingField = Literal["t1t2", "a1a2", "ii", "cccc", "yygggg", "bbb"]
DraftFormat = Literal["tac", "iwxxm", "both"]
DraftChannel = Literal["wis2", "edis"]


class DraftHeading(BaseModel):
    """Heading parts saved with a draft (each may still be empty).

    Attributes
    ----------
    t1t2 : str | None
        Data type, two letters.
    a1a2 : str | None
        Area, two letters.
    ii : str | None
        Bulletin number, 01 to 99.
    cccc : str | None
        Originator, four letters.
    yygggg : str | None
        Day 01-31, hour 00-23 and minute 00-59.
    bbb : str | None
        ``RR``, ``CC`` or ``AA`` then a letter A to X.
    """

    model_config = ConfigDict(extra="forbid")

    t1t2: str | None = Field(default=None, pattern=r"^[A-Z]{2}$")
    a1a2: str | None = Field(default=None, pattern=r"^[A-Z]{2}$")
    ii: str | None = Field(default=None, pattern=r"^(?:0[1-9]|[1-9][0-9])$")
    cccc: str | None = Field(default=None, pattern=r"^[A-Z]{4}$")
    yygggg: str | None = Field(default=None, pattern=_DAY_HOUR_MINUTE)
    bbb: str | None = Field(default=None, pattern=r"^(?:RR|CC|AA)[A-X]$")


def _topic(value: str | None) -> str | None:
    """Accept only a WIS2 aviation topic the backend builds, or ``None``.

    Parameters
    ----------
    value : str | None
        Candidate topic.

    Returns
    -------
    str | None
        ``value`` unchanged.

    Raises
    ------
    ValueError
        When the topic is not a METAR or TAF recommended aviation topic.
    """
    if value is None or TOPIC_RE.fullmatch(value):
        return value
    raise ValueError("Use a WIS2 aviation topic for METAR or TAF from WIS2 setup.")


class DraftIn(BaseModel):
    """A full draft bulletin.

    Attributes
    ----------
    title : str
        Short title, at most 120 characters.
    reports : list[ReportIn]
        Up to 20 reports.
    format : DraftFormat
        ``tac``, ``iwxxm`` or ``both``.
    heading : DraftHeading
        Heading parts.
    overrides : list[HeadingField]
        Heading parts the operator changed by hand.
    channel : DraftChannel
        ``wis2`` or ``edis``.
    contact_id : UUID | None
        Address book contact of the caller.
    topic : str | None
        WIS2 topic, at most 200 characters.
    subject : str | None
        EDIS email subject, at most 200 characters.
    """

    model_config = ConfigDict(extra="forbid")

    title: str = Field(default="", max_length=120)
    reports: list[ReportIn] = Field(default_factory=list, max_length=20)
    format: DraftFormat = "tac"
    heading: DraftHeading = Field(default_factory=DraftHeading)
    overrides: list[HeadingField] = Field(default_factory=list, max_length=6)
    channel: DraftChannel = "wis2"
    contact_id: UUID | None = None
    topic: str | None = Field(default=None, max_length=200)
    subject: str | None = Field(default=None, max_length=200)

    @field_validator("title")
    @classmethod
    def _title(cls, value: str) -> str:
        """Trim the title and reject control characters.

        Parameters
        ----------
        value : str
            Candidate title.

        Returns
        -------
        str
            Trimmed title.
        """
        return line_text(value, required=False)

    @field_validator("subject")
    @classmethod
    def _subject(cls, value: str | None) -> str | None:
        """Reject control and text direction characters in the subject.

        Parameters
        ----------
        value : str | None
            Candidate text.

        Returns
        -------
        str | None
            Trimmed subject.
        """
        return None if value is None else line_text(value, required=False)

    @field_validator("topic")
    @classmethod
    def _topic(cls, value: str | None) -> str | None:
        """Accept only a topic the backend builds.

        Parameters
        ----------
        value : str | None
            Candidate topic.

        Returns
        -------
        str | None
            ``value`` unchanged.
        """
        return _topic(value)

    @field_validator("overrides")
    @classmethod
    def _overrides(cls, value: list[HeadingField]) -> list[HeadingField]:
        """Reject repeated override names.

        Parameters
        ----------
        value : list[HeadingField]
            Candidate list.

        Returns
        -------
        list[HeadingField]
            ``value`` unchanged.

        Raises
        ------
        ValueError
            When a name repeats.
        """
        if len(set(value)) != len(value):
            raise ValueError("List each field once.")
        return value


class DraftPatch(BaseModel):
    """Partial draft update; the merged draft is checked as ``DraftIn``.

    Attributes
    ----------
    title, reports, format, heading, overrides, channel, contact_id, topic, subject
        Same meaning as on ``DraftIn``; omitted keys keep their value.
    """

    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, max_length=120)
    reports: list[ReportIn] | None = Field(default=None, max_length=20)
    format: DraftFormat | None = None
    heading: DraftHeading | None = None
    overrides: list[HeadingField] | None = Field(default=None, max_length=6)
    channel: DraftChannel | None = None
    contact_id: UUID | None = None
    topic: str | None = Field(default=None, max_length=200)
    subject: str | None = Field(default=None, max_length=200)


__all__ = ["DraftChannel", "DraftFormat", "DraftHeading", "DraftIn", "DraftPatch", "HeadingField"]
