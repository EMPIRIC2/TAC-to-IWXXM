"""Request bodies for privacy consent, usage events, and error reports (TR-17).

Usage events carry no free text: every field is an enum, a bounded number,
an app route path from a fixed list, or a browser family. Report text, station
ids, and email addresses cannot be sent in a usage event. Field rules live in
``privacy_fields``.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StrictBool, StrictInt, field_validator

from .privacy_fields import AppPage, BrowserFamily, ClientId, check_single_line, clean_message, clean_stack, error_kind

USAGE_EVENT_NAMES: frozenset[str] = frozenset(
    {
        "page_view",
        "nav_click",
        "convert_started",
        "convert_finished",
        "convert_failed",
        "validate_finished",
        "download",
        "preference_saved",
        "consent_changed",
        "help_opened",
        "catalog_search",
        "code_search",
    }
)
"""Allowed usage event names (one list; extend here only)."""

EVENT_MAX_AGE = timedelta(days=7)
EVENT_MAX_FUTURE = timedelta(minutes=5)
MAX_EVENTS_PER_BATCH = 50

ProductCode = Literal["METAR", "SPECI", "TAF", "SIGMET", "AIRMET", "VAA", "TCA", "SWXA", "VONA"]
ConsentSource = Literal["banner", "privacy_page"]


def check_occurred_at(value: datetime) -> datetime:
    """
    Reject timestamps older than 7 days or more than 5 minutes ahead.

    Parameters
    ----------
    value : datetime
        Client timestamp (timezone-aware).

    Returns
    -------
    datetime
        The same timestamp in UTC.

    Raises
    ------
    ValueError
        When the timestamp is outside the accepted window.
    """
    now = datetime.now(UTC)
    if value < now - EVENT_MAX_AGE:
        msg = "occurred_at is older than 7 days"
        raise ValueError(msg)
    if value > now + EVENT_MAX_FUTURE:
        msg = "occurred_at is more than 5 minutes in the future"
        raise ValueError(msg)
    return value.astimezone(UTC)


class _Strict(BaseModel):
    """
    Base model that refuses unknown fields.

    Attributes
    ----------
    model_config : ConfigDict
        ``extra="forbid"``.
    """

    model_config = ConfigDict(extra="forbid")


class ConsentRequest(_Strict):
    """
    One consent choice from the banner or the privacy page.

    Attributes
    ----------
    client_id : UUID
        Anonymous browser id.
    analytics : bool
        Usage analytics allowed.
    error_reports : bool
        Error reports allowed.
    source : str
        ``banner`` or ``privacy_page``.
    dnt : bool
        Browser sent Do Not Track or Global Privacy Control.
    """

    client_id: ClientId
    analytics: StrictBool
    error_reports: StrictBool
    source: ConsentSource
    dnt: StrictBool = False


class UsageEvent(_Strict):
    """
    One usage event (no free-text fields).

    Attributes
    ----------
    name : str
        Event name from ``USAGE_EVENT_NAMES``.
    page : str
        App route path from ``AppPage``.
    occurred_at : datetime
        Client time (timezone-aware).
    product : str or None
        TAC product family.
    duration_ms : int or None
        Duration in milliseconds.
    viewport_w : int or None
        Viewport width in CSS pixels.
    viewport_h : int or None
        Viewport height in CSS pixels.
    browser : str or None
        Browser family and major version.
    """

    name: Annotated[str, Field(pattern=r"^[a-z][a-z0-9_]{0,47}$")]
    page: AppPage
    occurred_at: AwareDatetime
    product: ProductCode | None = None
    duration_ms: Annotated[StrictInt, Field(ge=0, le=3_600_000)] | None = None
    viewport_w: Annotated[StrictInt, Field(ge=0, le=10_000)] | None = None
    viewport_h: Annotated[StrictInt, Field(ge=0, le=10_000)] | None = None
    browser: BrowserFamily | None = None

    @field_validator("name")
    @classmethod
    def _known_name(cls, value: str) -> str:
        """
        Accept only allowlisted event names.

        Parameters
        ----------
        value : str
            Event name.

        Returns
        -------
        str
            The name.

        Raises
        ------
        ValueError
            When the name is not allowlisted.
        """
        if value not in USAGE_EVENT_NAMES:
            msg = "unknown event name"
            raise ValueError(msg)
        return value

    @field_validator("occurred_at")
    @classmethod
    def _in_window(cls, value: datetime) -> datetime:
        """
        Apply the accepted time window.

        Parameters
        ----------
        value : datetime
            Client time.

        Returns
        -------
        datetime
            UTC time.
        """
        return check_occurred_at(value)


class UsageEventsRequest(_Strict):
    """
    Batch of usage events for one client.

    Attributes
    ----------
    client_id : UUID
        Anonymous browser id.
    events : list of UsageEvent
        1 to 50 events.
    """

    client_id: ClientId
    events: Annotated[list[UsageEvent], Field(min_length=1, max_length=MAX_EVENTS_PER_BATCH)]


class ErrorReportRequest(_Strict):
    """
    One error report (message and stack are scrubbed before storage).

    Attributes
    ----------
    client_id : UUID
        Anonymous browser id.
    kind : str
        JS error name; names outside ``ERROR_KINDS`` are stored as ``Error``.
    message : str
        Error message (1 to 500 characters); line breaks become spaces.
    page : str
        App route path from ``AppPage``.
    occurred_at : datetime
        Client time (timezone-aware).
    browser : str or None
        Browser family and major version.
    stack : str or None
        Stack trace (max 4000 characters).
    """

    client_id: ClientId
    kind: Annotated[str, Field(min_length=1, max_length=64)]
    message: Annotated[str, Field(min_length=1, max_length=500)]
    page: AppPage
    occurred_at: AwareDatetime
    browser: BrowserFamily | None = None
    stack: Annotated[str, Field(max_length=4000)] | None = None

    @field_validator("kind")
    @classmethod
    def _allowed_kind(cls, value: str) -> str:
        """
        Refuse hidden characters, then map the name to the allowlist.

        Parameters
        ----------
        value : str
            Client error name.

        Returns
        -------
        str
            Allowlisted name or ``Error``.
        """
        return error_kind(check_single_line(value))

    @field_validator("message")
    @classmethod
    def _one_line_message(cls, value: str) -> str:
        """
        Make the message one line without hidden characters.

        Parameters
        ----------
        value : str
            Raw message.

        Returns
        -------
        str
            Cleaned message.
        """
        return clean_message(value)

    @field_validator("stack")
    @classmethod
    def _clean_stack(cls, value: str | None) -> str | None:
        """
        Drop hidden characters from the stack.

        Parameters
        ----------
        value : str or None
            Raw stack.

        Returns
        -------
        str or None
            Cleaned stack.
        """
        return None if value is None else clean_stack(value)

    @field_validator("occurred_at")
    @classmethod
    def _in_window(cls, value: datetime) -> datetime:
        """
        Apply the accepted time window.

        Parameters
        ----------
        value : datetime
            Client time.

        Returns
        -------
        datetime
            UTC time.
        """
        return check_occurred_at(value)


class ClientIdRequest(_Strict):
    """
    Body naming one browser (export and delete).

    Attributes
    ----------
    client_id : UUID
        Anonymous browser id.
    """

    client_id: ClientId


class ConsentRecord(BaseModel):
    """
    Stored consent choice.

    Attributes
    ----------
    client_id : UUID
        Anonymous browser id.
    analytics : bool
        Usage analytics allowed.
    error_reports : bool
        Error reports allowed.
    source : str
        ``banner``, ``privacy_page``, or ``delete``.
    dnt : bool
        Do Not Track or Global Privacy Control seen.
    policy_version : str
        Privacy policy version the choice applies to.
    recorded_at : datetime
        Server time of the choice.
    """

    client_id: UUID
    analytics: bool
    error_reports: bool
    source: Literal["banner", "privacy_page", "delete"]
    dnt: bool
    policy_version: str
    recorded_at: datetime


class AcceptedResponse(BaseModel):
    """
    Count of stored items.

    Attributes
    ----------
    accepted : int
        Items stored.
    """

    accepted: int


class PrivacyExportResponse(BaseModel):
    """
    Everything stored for one client, newest first.

    Attributes
    ----------
    client_id : UUID
        Anonymous browser id.
    exported_at : datetime
        Server time of the export.
    consent_history : list of dict
        Consent rows.
    usage_events : list of dict
        Usage event rows.
    error_reports : list of dict
        Error report rows.
    truncated : bool
        True when a list hit the 5000-row cap.
    """

    client_id: UUID
    exported_at: datetime
    consent_history: list[dict[str, object]]
    usage_events: list[dict[str, object]]
    error_reports: list[dict[str, object]]
    truncated: bool


class PrivacyDeleteResponse(BaseModel):
    """
    Result of deleting a client's data.

    Attributes
    ----------
    deleted_usage_events : int
        Usage events deleted.
    deleted_error_reports : int
        Error reports deleted.
    consent : ConsentRecord or None
        New consent record (everything off, source ``delete``); None when the
        client had no consent record, so nothing was written.
    """

    deleted_usage_events: int
    deleted_error_reports: int
    consent: ConsentRecord | None
