"""Request schemas for dissemination preparation (FR-096) [Corpus: api] [Corpus: fr FR-090..FR-097].

Station defaults, address book, heading builder and heading check. Draft
schemas live in ``dissemination_prep_drafts``. Every string has a maximum
length and every list a maximum size. Nothing here describes a send: sending
is not connected [Corpus: dissemination-posture].
"""

from __future__ import annotations

import re
from typing import Literal, Self
from urllib.parse import parse_qsl, urlsplit

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from .text_rules import ICAO_RE, line_text, normalize_icao, reject_control, upper_ascii

TTAAII_RE = re.compile(r"^[A-Z]{4}(?:0[1-9]|[1-9][0-9])$")
CCCC_RE = re.compile(r"^[A-Z]{4}$")
EMAIL_RE = re.compile(
    r"^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@"
    r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?"
    r"(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$"
)
_PRINTABLE_ASCII = re.compile(r"^[\x20-\x7E]+$")
_HOST_RE = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?$")
_SECRET_KEYS = frozenset({"token", "access_token", "key", "apikey", "secret", "password", "sig", "signature"})

ContactChannel = Literal["edis", "wis2", "email", "amhs"]
ContactProduct = Literal["METAR", "SPECI", "TAF", "SIGMET", "AIRMET", "ALL"]
ReportProduct = Literal["METAR", "SPECI", "TAF"]


def _ttaaii(value: str | None, prefixes: tuple[str, ...]) -> str | None:
    """Validate an optional station default TTAAii.

    Parameters
    ----------
    value : str | None
        Candidate ``T1T2A1A2ii``.
    prefixes : tuple[str, ...]
        Allowed ``T1T2`` values.

    Returns
    -------
    str | None
        Upper-case value, or ``None``.

    Raises
    ------
    ValueError
        When the shape or the data type is wrong.
    """
    if value is None:
        return None
    code = upper_ascii(value)
    if not TTAAII_RE.fullmatch(code):
        raise ValueError("Use four letters then a number 01 to 99, such as SATD31.")
    if code[:2] not in prefixes:
        raise ValueError(f"Start with {' or '.join(prefixes)}.")
    return code


class StationDefaultPatch(BaseModel):
    """Partial update of one station's bulletin defaults.

    Attributes
    ----------
    metar_ttaaii : str | None
        METAR heading start, ``SA`` + area + number.
    taf_ttaaii : str | None
        TAF heading start, ``FT`` or ``FC`` + area + number.
    cccc : str | None
        Originator location indicator.
    """

    model_config = ConfigDict(extra="forbid")

    metar_ttaaii: str | None = Field(default=None, max_length=6)
    taf_ttaaii: str | None = Field(default=None, max_length=6)
    cccc: str | None = Field(default=None, max_length=4)

    @field_validator("metar_ttaaii")
    @classmethod
    def _metar(cls, value: str | None) -> str | None:
        """Check the METAR TTAAii.

        Parameters
        ----------
        value : str | None
            Candidate.

        Returns
        -------
        str | None
            Normalised value.
        """
        return _ttaaii(value, ("SA",))

    @field_validator("taf_ttaaii")
    @classmethod
    def _taf(cls, value: str | None) -> str | None:
        """Check the TAF TTAAii.

        Parameters
        ----------
        value : str | None
            Candidate.

        Returns
        -------
        str | None
            Normalised value.
        """
        return _ttaaii(value, ("FT", "FC"))

    @field_validator("cccc")
    @classmethod
    def _cccc(cls, value: str | None) -> str | None:
        """Check the originator.

        Parameters
        ----------
        value : str | None
            Candidate.

        Returns
        -------
        str | None
            Normalised value.

        Raises
        ------
        ValueError
            When it is not four letters.
        """
        if value is None:
            return None
        code = upper_ascii(value)
        if not CCCC_RE.fullmatch(code):
            raise ValueError("Use four letters.")
        return code


def _https_error(address: str) -> str | None:
    """Return why an https contact link is refused, or ``None``.

    Parameters
    ----------
    address : str
        Candidate link.

    Returns
    -------
    str | None
        Error text; ``None`` when the link is allowed.
    """
    parts = urlsplit(address)
    host = parts.hostname
    if parts.scheme != "https" or not host or " " in address:
        return "Use an https:// link with a host name."
    if not host.isascii() or not _HOST_RE.fullmatch(host):
        return "Use an ASCII host name. Write an international name in its xn-- form."
    if "@" in parts.netloc:
        return "Remove the user name and password from the link."
    pairs = parse_qsl(parts.query, keep_blank_values=True) + parse_qsl(parts.fragment, keep_blank_values=True)
    if any(key.strip().lower() in _SECRET_KEYS for key, _ in pairs):
        return "Remove keys, tokens and passwords from the link."
    return None


def _check_address(channel: str, address: str) -> None:
    """Check a contact address against its channel's rules.

    Parameters
    ----------
    channel : str
        ``edis``, ``wis2``, ``email`` or ``amhs``.
    address : str
        Address or link.

    Raises
    ------
    ValueError
        When the address does not fit the channel.
    """
    if "javascript:" in address.lower():
        raise ValueError("This address is not allowed.")
    if channel in ("email", "edis"):
        if not EMAIL_RE.fullmatch(address):
            raise ValueError("Use an email address, such as ops@example.org.")
        return
    if channel == "wis2":
        problem = _https_error(address)
        if problem is not None:
            raise ValueError(problem)
        return
    if not _PRINTABLE_ASCII.fullmatch(address):
        raise ValueError("Use printable ASCII for the AMHS address.")


class ContactIn(BaseModel):
    """One address book contact.

    Attributes
    ----------
    name : str
        Display name, 1 to 80 characters.
    channel : ContactChannel
        How the contact receives bulletins.
    address : str
        Email, https link or AMHS O/R address.
    products : list[ContactProduct]
        Products the contact takes, or ``["ALL"]``.
    """

    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=80)
    channel: ContactChannel
    address: str = Field(min_length=1, max_length=320)
    products: list[ContactProduct] = Field(min_length=1, max_length=6)

    @field_validator("name")
    @classmethod
    def _name(cls, value: str) -> str:
        """Trim the name and reject control characters.

        Parameters
        ----------
        value : str
            Candidate name.

        Returns
        -------
        str
            Trimmed name.

        Raises
        ------
        ValueError
            When the name is blank.
        """
        trimmed = line_text(value, required=False)
        if not trimmed:
            raise ValueError("Enter a name.")
        return trimmed

    @field_validator("address")
    @classmethod
    def _address(cls, value: str) -> str:
        """Trim the address and reject control characters.

        Parameters
        ----------
        value : str
            Candidate address.

        Returns
        -------
        str
            Trimmed address.
        """
        return reject_control(value).strip()

    @field_validator("products")
    @classmethod
    def _products(cls, value: list[ContactProduct]) -> list[ContactProduct]:
        """Reject repeats, and ``ALL`` mixed with named products.

        Parameters
        ----------
        value : list[ContactProduct]
            Candidate list.

        Returns
        -------
        list[ContactProduct]
            ``value`` unchanged.

        Raises
        ------
        ValueError
            On repeats or a mixed ``ALL``.
        """
        if len(set(value)) != len(value):
            raise ValueError("List each product once.")
        if "ALL" in value and len(value) > 1:
            raise ValueError("Use ALL on its own.")
        return value

    @model_validator(mode="after")
    def _channel_address(self) -> Self:
        """Check the address against the channel.

        Returns
        -------
        Self
            This model.
        """
        _check_address(self.channel, self.address)
        return self


class ContactPatch(BaseModel):
    """Partial contact update (the merged result is checked as ``ContactIn``).

    Attributes
    ----------
    name : str | None
        New name.
    channel : ContactChannel | None
        New channel.
    address : str | None
        New address.
    products : list[ContactProduct] | None
        New product list.
    """

    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, max_length=80)
    channel: ContactChannel | None = None
    address: str | None = Field(default=None, max_length=320)
    products: list[ContactProduct] | None = Field(default=None, max_length=6)


class ReportIn(BaseModel):
    """One report to put in a bulletin.

    Attributes
    ----------
    product : ReportProduct
        ``METAR``, ``SPECI`` or ``TAF``.
    tac : str
        Report text, at most 4000 characters.
    """

    model_config = ConfigDict(extra="forbid")

    product: ReportProduct
    tac: str = Field(min_length=1, max_length=4000)

    @field_validator("tac")
    @classmethod
    def _tac(cls, value: str) -> str:
        """Reject control characters other than line breaks and tabs.

        Parameters
        ----------
        value : str
            Report text.

        Returns
        -------
        str
            ``value`` unchanged.
        """
        return reject_control(value, keep_lines=True)


class HeadingRequest(BaseModel):
    """Input of the heading builder.

    Attributes
    ----------
    reports : list[ReportIn]
        1 to 20 reports; the first one sets the station and time.
    station_override : str | None
        Station to use instead of the first report's station.
    """

    model_config = ConfigDict(extra="forbid")

    reports: list[ReportIn] = Field(min_length=1, max_length=20)
    station_override: str | None = Field(default=None, max_length=4)

    @field_validator("station_override")
    @classmethod
    def _station(cls, value: str | None) -> str | None:
        """Normalise the override station.

        Parameters
        ----------
        value : str | None
            Candidate ICAO.

        Returns
        -------
        str | None
            Upper-case ICAO or ``None``.
        """
        return None if value is None else normalize_icao(value)


class HeadingCheckRequest(BaseModel):
    """Heading fields to check. Field errors come back in the response, not as 422.

    Attributes
    ----------
    t1t2, a1a2, ii, cccc, yygggg, bbb : str | None
        Heading parts as the operator typed them.
    """

    model_config = ConfigDict(extra="forbid")

    t1t2: str | None = Field(default=None, max_length=8)
    a1a2: str | None = Field(default=None, max_length=8)
    ii: str | None = Field(default=None, max_length=8)
    cccc: str | None = Field(default=None, max_length=8)
    yygggg: str | None = Field(default=None, max_length=8)
    bbb: str | None = Field(default=None, max_length=8)

    @field_validator("t1t2", "a1a2", "ii", "cccc", "yygggg", "bbb")
    @classmethod
    def _plain(cls, value: str | None) -> str | None:
        """Reject control characters so the fields can be echoed safely.

        Parameters
        ----------
        value : str | None
            Field text.

        Returns
        -------
        str | None
            ``value`` unchanged.
        """
        return None if value is None else reject_control(value)


__all__ = [
    "CCCC_RE",
    "ICAO_RE",
    "ContactChannel",
    "ContactIn",
    "ContactPatch",
    "ContactProduct",
    "HeadingCheckRequest",
    "HeadingRequest",
    "ReportIn",
    "ReportProduct",
    "StationDefaultPatch",
    "normalize_icao",
    "reject_control",
]
