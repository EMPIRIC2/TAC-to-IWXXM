"""Request and response models for the station incident log (FR-095).

[Corpus: api] [Corpus: fr FR-095]
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from src.schemas.text_rules import line_text, reject_control

MetricId = Literal[
    "metar_availability",
    "metar_timeliness",
    "taf_availability",
    "taf_timeliness",
    "tac_syntax_validity",
    "iwxxm_xsd_pass",
    "iwxxm_schematron_pass",
    "metar_rule_conformance",
    "taf_rule_conformance",
]


class IncidentCreateRequest(BaseModel):
    """
    Body of ``POST /station-health/incidents``.

    Attributes
    ----------
    icao : str
        Station ICAO (normalised to upper case).
    metric_id : MetricId
        One of the nine metric ids.
    title : str
        Title, 1-160 characters after trimming.
    detail : str
        What happened (at most 2000 characters).
    corrective_action : str
        What was done (at most 2000 characters).
    """

    model_config = ConfigDict(extra="forbid")

    icao: str = Field(min_length=4, max_length=8)
    metric_id: MetricId
    title: str = Field(max_length=160)
    detail: str = Field(default="", max_length=2000)
    corrective_action: str = Field(default="", max_length=2000)

    @field_validator("title")
    @classmethod
    def _title(cls, value: str) -> str:
        """
        Trim the title; refuse control, direction and invisible-only text.

        Parameters
        ----------
        value : str
            Raw title.

        Returns
        -------
        str
            Trimmed title.

        Raises
        ------
        ValueError
            When the title is blank.
        """
        if not value.strip():
            raise ValueError("title must not be blank")
        return line_text(value, required=True)

    @field_validator("detail", "corrective_action")
    @classmethod
    def _text(cls, value: str) -> str:
        """
        Refuse control characters other than line breaks and tabs.

        Parameters
        ----------
        value : str
            Raw text.

        Returns
        -------
        str
            ``value`` unchanged.
        """
        return reject_control(value, keep_lines=True)


class IncidentUpdateRequest(BaseModel):
    """
    Body of ``PATCH /station-health/incidents/{id}``.

    Attributes
    ----------
    detail : str | None
        New detail text.
    corrective_action : str | None
        New corrective action text.
    status : Literal["open", "closed"] | None
        ``closed`` closes, ``open`` reopens.
    """

    model_config = ConfigDict(extra="forbid")

    detail: str | None = Field(default=None, max_length=2000)
    corrective_action: str | None = Field(default=None, max_length=2000)
    status: Literal["open", "closed"] | None = None

    @field_validator("detail", "corrective_action")
    @classmethod
    def _text(cls, value: str | None) -> str | None:
        """
        Refuse control characters other than line breaks and tabs.

        Parameters
        ----------
        value : str | None
            Raw text.

        Returns
        -------
        str | None
            ``value`` unchanged.
        """
        return None if value is None else reject_control(value, keep_lines=True)


class IncidentModel(BaseModel):
    """
    One incident.

    Attributes
    ----------
    id : str
        Incident id (UUID).
    icao : str
        Station ICAO.
    metric_id : str
        Metric id.
    title : str
        Title.
    detail : str
        Detail text.
    corrective_action : str
        Corrective action text.
    status : str
        ``open`` or ``closed``.
    opened_at : str
        Open time, ISO 8601 UTC.
    opened_by_me : bool
        True when the caller opened it (False for guests).
    closed_at : str | None
        Close time, ISO 8601 UTC.
    """

    id: str
    icao: str
    metric_id: str
    title: str
    detail: str
    corrective_action: str
    status: str
    opened_at: str
    opened_by_me: bool
    closed_at: str | None


class IncidentListResponse(BaseModel):
    """
    Incident list.

    Attributes
    ----------
    incidents : list[IncidentModel]
        Newest first, at most 500.
    """

    incidents: list[IncidentModel]


__all__ = ["IncidentCreateRequest", "IncidentListResponse", "IncidentModel", "IncidentUpdateRequest", "MetricId"]
