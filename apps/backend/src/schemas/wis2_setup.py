"""WIS2 setup request schemas (FR-097) [Corpus: api] [Corpus: dissemination-posture §4, §5].

Centre details, what to publish and the catalogue description. There is no
field for a WIS2 username, password, token or other credential: the app does
not collect them until a transport exists. ``extra="forbid"`` turns any such
key into a 422.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from .dissemination_prep import EMAIL_RE
from .text_rules import line_text, normalize_icao, reject_control

Wis2Product = Literal["metar_speci", "taf", "sigmet"]
Wis2Format = Literal["iwxxm_tac", "iwxxm", "tac"]
DataPolicy = Literal["recommended", "core"]
CENTRE_ID_PATTERN = r"^(?:[a-z0-9]+(?:-[a-z0-9]+)*)?$"


class Wis2Publish(BaseModel):
    """What to publish.

    Attributes
    ----------
    products : list[Wis2Product]
        Chosen products.
    format : Wis2Format
        ``iwxxm_tac``, ``iwxxm`` or ``tac``.
    stations : Literal["all"] | list[str]
        ``all`` or up to 50 ICAO indicators.
    """

    model_config = ConfigDict(extra="forbid")

    products: list[Wis2Product] = Field(default_factory=list, max_length=3)
    format: Wis2Format = "iwxxm_tac"
    stations: Literal["all"] | list[str] = "all"

    @field_validator("products")
    @classmethod
    def _products(cls, value: list[Wis2Product]) -> list[Wis2Product]:
        """Reject repeated products.

        Parameters
        ----------
        value : list[Wis2Product]
            Candidate list.

        Returns
        -------
        list[Wis2Product]
            ``value`` unchanged.

        Raises
        ------
        ValueError
            When a product repeats.
        """
        if len(set(value)) != len(value):
            raise ValueError("List each product once.")
        return value

    @field_validator("stations")
    @classmethod
    def _stations(cls, value: Literal["all"] | list[str]) -> Literal["all"] | list[str]:
        """Normalise the station list.

        Parameters
        ----------
        value : Literal["all"] | list[str]
            ``all`` or ICAO list.

        Returns
        -------
        Literal["all"] | list[str]
            ``all`` or upper-case ICAO list.

        Raises
        ------
        ValueError
            When the list is longer than 50 or repeats a station.
        """
        if value == "all":
            return value
        if len(value) > 50:
            raise ValueError("Choose at most 50 stations.")
        codes = [normalize_icao(item) for item in value]
        if len(set(codes)) != len(codes):
            raise ValueError("List each station once.")
        return codes


class Wis2Catalogue(BaseModel):
    """Catalogue description (WCMP2 record text).

    Attributes
    ----------
    title : str
        Title, at most 160 characters.
    data_policy : DataPolicy
        ``recommended`` (default) or ``core``.
    description : str
        Description, at most 2000 characters.
    """

    model_config = ConfigDict(extra="forbid")

    title: str = Field(default="", max_length=160)
    data_policy: DataPolicy = "recommended"
    description: str = Field(default="", max_length=2000)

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

    @field_validator("description")
    @classmethod
    def _description(cls, value: str) -> str:
        """Reject control characters other than line breaks.

        Parameters
        ----------
        value : str
            Candidate description.

        Returns
        -------
        str
            Trimmed description.
        """
        return reject_control(value, keep_lines=True).strip()


class Wis2SetupPatch(BaseModel):
    """Partial WIS2 setup update. Omitted keys keep their value.

    Attributes
    ----------
    centre_name : str | None
        Centre name, at most 120 characters.
    country : str | None
        Country, at most 80 characters.
    centre_id : str | None
        WIS2 centre-id: lower case words joined by hyphens, or empty.
    contact_email : str | None
        Email address, or empty.
    publish : Wis2Publish | None
        What to publish (replaced whole).
    catalogue : Wis2Catalogue | None
        Catalogue description (replaced whole).
    """

    model_config = ConfigDict(extra="forbid")

    centre_name: str | None = Field(default=None, max_length=120)
    country: str | None = Field(default=None, max_length=80)
    centre_id: str | None = Field(default=None, max_length=64, pattern=CENTRE_ID_PATTERN)
    contact_email: str | None = Field(default=None, max_length=320)
    publish: Wis2Publish | None = None
    catalogue: Wis2Catalogue | None = None

    @field_validator("centre_name", "country")
    @classmethod
    def _text(cls, value: str | None) -> str | None:
        """Trim names and reject control characters.

        Parameters
        ----------
        value : str | None
            Candidate text.

        Returns
        -------
        str | None
            Trimmed text.
        """
        return None if value is None else line_text(value, required=False)

    @field_validator("contact_email")
    @classmethod
    def _email(cls, value: str | None) -> str | None:
        """Accept an email address or an empty string.

        Parameters
        ----------
        value : str | None
            Candidate address.

        Returns
        -------
        str | None
            Trimmed address.

        Raises
        ------
        ValueError
            When the text is not an email address.
        """
        if value is None:
            return None
        text = value.strip()
        if text and not EMAIL_RE.fullmatch(text):
            raise ValueError("Use an email address, such as ops@example.org.")
        return text


__all__ = [
    "CENTRE_ID_PATTERN",
    "DataPolicy",
    "Wis2Catalogue",
    "Wis2Format",
    "Wis2Product",
    "Wis2Publish",
    "Wis2SetupPatch",
]
