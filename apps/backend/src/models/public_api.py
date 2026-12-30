"""Request and answer shapes of the four main routes, and the shared error shape.

[Corpus: api §convert §lint-tac §decode-tac §validate] [Corpus: fr FR-105]
"""

from __future__ import annotations

import datetime as dt
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field

from .conversion_stop_point import ConvertStopPoint

IwxxmVersion = Literal["2025-2", "2023-1"]
Severity = Literal["error", "warning", "info"]
Step = Literal["lint", "decode", "convert", "xml", "xsd", "schematron", "references", "codes"]
StepResult = Literal["passed", "failed", "skipped"]

DEFAULT_IWXXM_VERSION: IwxxmVersion = "2025-2"


def _lower(value: object) -> object:
    """
    Accept a product in any letter case.

    Parameters
    ----------
    value : object
        Product as sent.

    Returns
    -------
    object
        Trimmed lower-case text, or the value itself when it is not text.
    """
    return value.strip().lower() if isinstance(value, str) else value


def _not_blank(value: object) -> object:
    """
    Turn blank text into empty text, so that the length rule refuses it.

    Parameters
    ----------
    value : object
        Text as sent.

    Returns
    -------
    object
        Empty text for blank text, else the value itself.
    """
    return "" if isinstance(value, str) and not value.strip() else value


Product = Annotated[
    Literal["metar", "speci", "taf", "sigmet", "airmet", "vaa", "tca", "swxa", "vona"],
    BeforeValidator(_lower),
]
Text = Annotated[str, BeforeValidator(_not_blank), Field(min_length=1)]


class _Input(BaseModel):
    """Base of the request bodies: an input that is not listed is refused by name."""

    model_config = ConfigDict(extra="forbid", strict=True)


class ConvertOptions(_Input):
    """
    Inputs of ``POST /convert`` beside the text or the files.

    Attributes
    ----------
    product : str
        TAC product.
    iwxxm_version : str
        IWXXM version to write.
    heading : str | None
        Bulletin heading, for text that has none.
    date : datetime.date | None
        Day of the reports.
    keep_remarks : bool
        Write the remarks as a comment.
    """

    product: Product = Field(description="TAC product")
    iwxxm_version: IwxxmVersion = Field(default=DEFAULT_IWXXM_VERSION, description="IWXXM version to write")
    heading: str | None = Field(
        default=None,
        description="Bulletin heading (TTAAii CCCC YYGGgg, optional BBB), for text that has none",
        examples=["SAUS31 KWBC 281700"],
    )
    date: dt.date | None = Field(
        default=None,
        description="Day of the reports (YYYY-MM-DD). A TAC has only the day of the month. Today in UTC if absent",
    )
    keep_remarks: bool = Field(
        default=False,
        description="METAR and SPECI: write the text after RMK as a comment at the end of the IWXXM",
    )


class ConvertRequest(ConvertOptions):
    """
    JSON body of ``POST /convert``.

    Attributes
    ----------
    tac : str
        One report, several reports, or a bulletin with its heading.
    """

    tac: Text = Field(
        description="One report, several reports, or a bulletin with its heading",
        examples=["METAR KJFK 281651Z 18012KT 10SM FEW040 15/07 A3005="],
    )


class LintRequest(_Input):
    """
    JSON body of ``POST /lint-tac``.

    Attributes
    ----------
    tac : str
        TAC text.
    product : str
        TAC product.
    """

    tac: Text = Field(description="TAC text", examples=["METAR KJFK 281651Z 18012KT 10SM FEW040 15/07 A3005="])
    product: Product = Field(description="TAC product")


class DecodeRequest(LintRequest):
    """
    JSON body of ``POST /decode-tac``.

    Attributes
    ----------
    tac : str
        TAC text.
    product : str
        TAC product.
    """


class ValidateRequest(_Input):
    """
    JSON body of ``POST /validate``.

    Attributes
    ----------
    iwxxm : str
        IWXXM document.
    iwxxm_version : str
        IWXXM version to check against.
    """

    iwxxm: Text = Field(description="IWXXM document (XML)")
    iwxxm_version: IwxxmVersion = Field(default=DEFAULT_IWXXM_VERSION, description="IWXXM version to check against")


class Issue(BaseModel):
    """
    One finding, the same on every route.

    Attributes
    ----------
    code : str
        Rule code, listed by ``GET /lint-issue-catalog``.
    severity : str
        How serious it is.
    message : str
        What is wrong.
    hint : str | None
        How to fix it.
    step : str
        Step that found it.
    start : int | None
        First character.
    end : int | None
        Character after the last one.
    """

    code: str = Field(description="Rule code. GET /lint-issue-catalog explains each one")
    severity: Severity = Field(description="An error makes ok false; a warning or info does not")
    message: str = Field(description="What is wrong, in plain words")
    hint: str | None = Field(default=None, description="How to fix it, if known")
    step: Step = Field(description="Step that found it")
    start: int | None = Field(default=None, description="Position of the first character, from 0, if known")
    end: int | None = Field(default=None, description="Position after the last character, if known")


class ConvertedReport(BaseModel):
    """
    Answer for one report.

    Attributes
    ----------
    ok : bool
        True when the report is converted and has no error.
    tac : str
        Text of the report; issue positions count from its start.
    iwxxm : str | None
        IWXXM document, or null when none could be written.
    complete : bool
        True when each part of the TAC is in the IWXXM.
    stopped_at : ConvertStopPoint | None
        Group of the first error, and how to fix it.
    issues : list[Issue]
        Findings.
    """

    ok: bool = Field(description="True when the report is converted and has no error")
    tac: str = Field(description="Text of the report. Issue positions count from its start")
    iwxxm: str | None = Field(description="IWXXM document, or null when none could be written")
    complete: bool = Field(description="True when each part of the TAC is in the IWXXM")
    stopped_at: ConvertStopPoint | None = Field(description="Group of the first error, or null without an error")
    issues: list[Issue]


class ConvertResponse(BaseModel):
    """
    Answer of ``POST /convert``.

    Attributes
    ----------
    ok : bool
        True when every report is ok.
    reports : list[ConvertedReport]
        One entry per report, in order.
    """

    ok: bool = Field(description="True when every report is ok")
    reports: list[ConvertedReport] = Field(description="One entry per report, in the order they were sent")


class LintResponse(BaseModel):
    """
    Answer of ``POST /lint-tac``.

    Attributes
    ----------
    ok : bool
        True without an error.
    issues : list[Issue]
        Findings.
    """

    ok: bool = Field(description="True when there is no error")
    issues: list[Issue]


class DecodeSegment(BaseModel):
    """
    One decoded group of a report.

    Attributes
    ----------
    start : int
        First character.
    end : int
        Character after the last one.
    code : str
        TAC text of the group.
    explanation : str
        Meaning in plain words.
    iwxxm_element : str | None
        IWXXM element of the group.
    iwxxm_fragment : str | None
        Excerpt of that element.
    """

    start: int = Field(description="Position of the first character, from 0")
    end: int = Field(description="Position after the last character")
    code: str = Field(description="TAC text of the group", examples=["18012KT"])
    explanation: str = Field(description="Meaning in plain words")
    iwxxm_element: str | None = Field(default=None, description="IWXXM element that holds this group")
    iwxxm_fragment: str | None = Field(default=None, description="Excerpt of that element")


class DecodeResidual(BaseModel):
    """
    Text that the decoder could not read.

    Attributes
    ----------
    start : int
        First character.
    end : int
        Character after the last one.
    text : str
        The text.
    """

    start: int = Field(description="Position of the first character, from 0")
    end: int = Field(description="Position after the last character")
    text: str


class DecodeResponse(BaseModel):
    """
    Answer of ``POST /decode-tac``.

    Attributes
    ----------
    segments : list[DecodeSegment]
        Decoded groups in report order.
    residuals : list[DecodeResidual]
        Text that could not be decoded.
    summary : str
        The report as one paragraph.
    """

    segments: list[DecodeSegment] = Field(description="Decoded groups in report order")
    residuals: list[DecodeResidual] = Field(description="Text that could not be decoded")
    summary: str = Field(description="The report as one plain-language paragraph")


class ValidateSteps(BaseModel):
    """
    Result of each check of ``POST /validate``.

    Attributes
    ----------
    xml : str
        Well-formed XML.
    xsd : str
        IWXXM schema.
    schematron : str
        IWXXM business rules.
    references : str
        Links inside the document.
    codes : str
        WMO code lists.
    """

    xml: StepResult = Field(description="Well-formed XML")
    xsd: StepResult = Field(description="IWXXM schema (XSD)")
    schematron: StepResult = Field(description="IWXXM business rules (Schematron)")
    references: StepResult = Field(description="Links inside the document")
    codes: StepResult = Field(description="WMO code lists")


class ReadableValue(BaseModel):
    """
    One value of an IWXXM document in plain words.

    Attributes
    ----------
    value : str
        Value with its unit.
    explanation : str
        What the value is.
    """

    value: str = Field(description="Value with its unit", examples=["12 kt"])
    explanation: str = Field(description="What the value is", examples=["Mean wind speed"])


class ValidateResponse(BaseModel):
    """
    Answer of ``POST /validate``.

    Attributes
    ----------
    ok : bool
        True when no check failed.
    steps : ValidateSteps
        Result of each check.
    issues : list[Issue]
        Findings.
    values : list[ReadableValue]
        Main values of the document in plain words.
    """

    ok: bool = Field(description="True when no check failed")
    steps: ValidateSteps
    issues: list[Issue]
    values: list[ReadableValue] = Field(description="Main values of the document in plain words")


class ErrorResponse(BaseModel):
    """
    Body of every error answer (status 4xx and 5xx).

    Attributes
    ----------
    code : str
        Short name of the error.
    message : str
        What went wrong.
    hint : str | None
        What to do.
    """

    code: str = Field(description="Short name of the error, for programs", examples=["unknown_input"])
    message: str = Field(description="What went wrong, in plain words", examples=["Unknown input: manual_text"])
    hint: str | None = Field(default=None, description="What to do, if known")


class HealthResponse(BaseModel):
    """
    Answer of ``GET /health``.

    Attributes
    ----------
    status : str
        ``healthy`` or ``degraded``.
    version : str
        API version.
    tac2iwxxm_available : bool
        Whether a test report converts.
    schematron_available : bool
        Whether the Schematron rules can run.
    timestamp : datetime.datetime
        Time of the check in UTC.
    service : str
        Service name.
    """

    status: str
    version: str
    tac2iwxxm_available: bool
    schematron_available: bool = True
    timestamp: dt.datetime = Field(default_factory=lambda: dt.datetime.now(dt.UTC).replace(tzinfo=None))
    service: str = Field(default="metar-to-iwxxm")
