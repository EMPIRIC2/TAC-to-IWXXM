"""Pydantic schemas for METAR conversion API responses."""

from datetime import UTC, datetime
from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, computed_field
from tac2iwxxm.models import INCOMPLETE_CODES

from .conversion_stop_point import ConvertStopPoint


class ConversionIssueSeverity(StrEnum):
    """Severity level for conversion and validation issues."""

    CRITICAL = "critical"
    ERROR = "error"
    WARNING = "warning"
    INFO = "info"


class ConversionIssue(BaseModel):
    """
    Structured issue for a single conversion input item.


    Attributes
    ----------
    _ : object
        See implementation.
    """

    source: str = Field(
        ...,
        description="Input source identifier (e.g., 'manual_input' or filename)",
        examples=["manual_input", "EGLL_231750Z.txt"],
    )
    message: str = Field(..., description="Human-readable issue message", min_length=1)
    hint: str | None = Field(
        default=None,
        description="Concise suggested fix for the user",
        examples=["Start the report with METAR or SPECI and a valid ICAO code"],
    )
    code: str | None = Field(
        default=None,
        description="Machine-readable issue code",
        examples=["MISSING_KEYWORD", "INVALID_ICAO_FORMAT"],
    )
    severity: ConversionIssueSeverity = Field(
        default=ConversionIssueSeverity.ERROR,
        description="Issue severity",
    )
    layer: str | None = Field(
        default=None,
        description="Validation layer associated with the issue",
        examples=["airport_icao", "tac_syntax"],
    )
    location: str | None = Field(
        default=None,
        description="Optional location context from parser/validator",
        examples=["line 1, column 12"],
    )
    start: int | None = Field(
        default=None,
        description="Optional inclusive character offset into the source TAC",
        ge=0,
    )
    end: int | None = Field(
        default=None,
        description="Optional exclusive character offset into the source TAC",
        ge=0,
    )


class ProfileOutputSpecModel(BaseModel):
    """
    CA_ECCC exchange output fields for a converted report.


    Attributes
    ----------
    _ : object
        See implementation.
    """

    semantic_profile: str = Field(..., description="Semantic profile id (e.g. CA_ECCC)")
    file_naming_pattern: str = Field(..., description="MSC IWXXM filename pattern")
    wmo_header_designator: str = Field(..., description="WMO AHL designator prefix for the product")
    distribution_path_template: str = Field(..., description="HTTPS distribution path template")
    iwxxm_version_pin: str = Field(..., description="Pinned IWXXM version for this profile line")
    suggested_filename: str | None = Field(
        default=None,
        description="Suggested MSC filename when AHL context is known",
    )
    wmo_ahl_header: str | None = Field(
        default=None,
        description="Formatted WMO AHL header when bulletin context is known",
    )
    distribution_path: str | None = Field(
        default=None,
        description="Expanded distribution path when computable",
    )
    translation_centre_designator: str | None = Field(
        default=None,
        description="Configured translation centre designator",
    )
    translation_centre_name: str | None = Field(
        default=None,
        description="Configured translation centre name",
    )


class GroupTrace(BaseModel):
    """
    TAC group that produced one IWXXM element in a preview.


    Attributes
    ----------
    _ : object
        See implementation.
    """

    start: int = Field(..., ge=0, description="Inclusive character offset into the TAC")
    end: int = Field(..., ge=0, description="Exclusive character offset into the TAC")
    token: str = Field(..., description="TAC text of the group")
    element: str = Field(..., description="IWXXM element name, without a namespace prefix")
    occurrence: int = Field(
        ...,
        ge=0,
        description="How many earlier groups in this preview used the same element name",
    )
    scope: Literal["line", "block"] = Field(
        ...,
        description="line marks the opening tag; block marks through the closing tag",
    )


class FailedSpan(BaseModel):
    """
    Character span marking a soft-preview failure.


    Attributes
    ----------
    _ : object
        See implementation.
    """

    start: int = Field(..., ge=0, description="Inclusive character offset into source TAC")
    end: int = Field(..., ge=0, description="Exclusive character offset into source TAC")
    code: str | None = Field(default=None, description="Machine-readable failure code")
    message: str | None = Field(default=None, description="Human-readable failure message")


class ConversionResult(BaseModel):
    """
    Individual conversion result for a single METAR input.


    Attributes
    ----------
    _ : object
        See implementation.
    """

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "KJFK_231751Z.txt",
                "content": "<?xml version='1.0' encoding='utf-8'?>\n<iwxxm:METAR gml:id='METAR_KJFK_231751Z'>\n  <iwxxm:issueTime>\n    <gml:TimeInstant gml:id='TP1'>\n      <gml:timePosition>2023-09-23T17:51:00Z</gml:timePosition>\n    </gml:TimeInstant>\n  </iwxxm:issueTime>\n</iwxxm:METAR>",
                "source": "file",
                "size_bytes": 1452,
            }
        }
    )

    name: str = Field(
        ..., description="Output filename for this conversion", examples=["manual_input.txt", "KJFK_231751Z.txt"]
    )
    content: str = Field(
        ...,
        description="Complete IWXXM XML document as UTF-8 text",
        min_length=1,
    )
    tac_input: str | None = Field(
        default=None,
        description="Original TAC input that produced this IWXXM output",
        examples=["METAR FAOR 101200Z COR 33003KT CAVOK 04/M00 Q1023="],
    )
    source: str = Field(
        ...,
        description="Source of input: 'manual' for text input, filename for uploads",
        examples=["manual", "KJFK.txt"],
    )
    size_bytes: int = Field(..., description="Output XML document size in bytes", ge=0, examples=[1452, 2048])


class ConversionResponseMetadata(BaseModel):
    """Nested convert response metadata (extra keys allowed for wire stability).

    Attributes
    ----------
    bulletin_id : str | None
        Optional bulletin identifier.
    product : str | None
        Optional product family.
    """

    model_config = ConfigDict(extra="allow")

    bulletin_id: str | None = Field(default=None, description="Optional bulletin identifier")
    product: str | None = Field(default=None, description="Optional product family")


class ConversionResponse(BaseModel):
    """
    Response from conversion endpoint with results and errors.


    Attributes
    ----------
    _ : object
        See implementation.
    """

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "results": [
                    {
                        "name": "manual_input.txt",
                        "content": "<?xml version='1.0' encoding='utf-8'?>...",
                        "source": "manual",
                        "size_bytes": 1452,
                    },
                    {
                        "name": "EGLL_231750Z.txt",
                        "content": "<?xml version='1.0' encoding='utf-8'?>...",
                        "source": "EGLL.txt",
                        "size_bytes": 1389,
                    },
                ],
                "errors": [],
                "issues": [],
                "total_processed": 2,
                "successful": 2,
                "failed": 0,
            }
        }
    )

    results: list[ConversionResult] = Field(
        default_factory=list, description="Successfully converted IWXXM XML documents"
    )
    errors: list[str] = Field(default_factory=list, description="Error messages for failed conversions")
    issues: list[ConversionIssue] = Field(
        default_factory=list,
        description="Structured issues (errors/warnings/info) for failed or partial conversions",
    )
    total_processed: int = Field(
        ..., ge=0, description="Total number of inputs processed (manual_text + files)", examples=[2, 5]
    )
    successful: int = Field(..., ge=0, description="Number of successful conversions", examples=[2, 4])
    failed: int = Field(..., ge=0, description="Number of failed conversions", examples=[0, 1])
    metadata: ConversionResponseMetadata = Field(
        default_factory=ConversionResponseMetadata,
        description="Echoed request metadata such as bulletin_id, issuing_center, and validation options",
    )
    ok: bool | None = Field(
        default=None,
        description="Soft-preview envelope flag; set when preview=true",
    )
    failed_spans: list[FailedSpan] = Field(
        default_factory=list,
        description="Soft-preview failed character spans; empty when preview omitted/false",
    )
    group_trace: list[GroupTrace] = Field(
        default_factory=list,
        description=(
            "Preview pairing of TAC groups to IWXXM elements. "
            "Empty when preview is omitted or the product has no pairing."
        ),
    )
    raised_severities: list[str] = Field(
        default_factory=list,
        description=(
            "Severities considered raised for this response given Strict and step flags. "
            "All issues remain in issues arrays."
        ),
    )
    stopped_at: ConvertStopPoint | None = Field(
        default=None,
        description=(
            "Where a single pasted report stopped: the failing group, its position and "
            "role, and how to fix it. Null when nothing blocks."
        ),
    )

    @computed_field(  # type: ignore[prop-decorator]
        description=(
            "True when each part of each report is in the IWXXM. False when a conversion failed "
            "or when an issue quotes text that is not in the IWXXM."
        )
    )
    @property
    def complete(self) -> bool:
        """
        Tell whether each part of each report is in the IWXXM.

        Returns
        -------
        bool
            False when a conversion failed or an issue names text that is not in the IWXXM.
        """
        return not self.errors and not any(issue.code in INCOMPLETE_CODES for issue in self.issues)


class ErrorDetail(BaseModel):
    """
    Detailed error response.


    Attributes
    ----------
    _ : object
        See implementation.
    """

    message: str
    errors: list[str] = Field(default_factory=list)
    issues: list[ConversionIssue] = Field(default_factory=list)
    total_errors: int = Field(..., ge=0)
    stopped_at: ConvertStopPoint | None = Field(
        default=None,
        description="Where a single pasted report stopped, when it can be placed on one group",
    )


class HealthResponse(BaseModel):
    """
    Health check response.


    Attributes
    ----------
    _ : object
        See implementation.
    """

    status: str
    version: str
    tac2iwxxm_available: bool
    schematron_available: bool = True
    timestamp: datetime = Field(default_factory=lambda: datetime.now(UTC).replace(tzinfo=None))
    service: str = Field(default="metar-to-iwxxm")


class ConversionRequest(BaseModel):
    """
    Request for METAR to IWXXM conversion via JSON body.


    Attributes
    ----------
    _ : object
        See implementation.
    """

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "metars": [
                    "KJFK 121853Z 24008KT 10SM FEW250 M04/M17 A3034 RMK AO2 SLP279 T10441172",
                    "EGLL 121850Z 09012KT 9999 FEW040 05/M01 Q1023 NOSIG",
                ],
                "version": "2025-2",
                "validation_level": "comprehensive",
                "stop_on_error": False,
            }
        }
    )

    metars: list[str] = Field(
        default_factory=list,
        description="Optional list of METAR message strings to convert",
        max_length=1000,
        examples=[["KJFK 121853Z 24008KT 10SM FEW250 M04/M17 A3034"]],
    )
    version: str = Field(
        default="",
        description="Target IWXXM version; omit to use the profile-aware default",
        pattern=r"^\d{4}-\d+$",
        examples=["2025-2", "2023-1"],
    )
    validation_level: str | None = Field(
        default="basic",
        description="Validation depth: 'basic', 'schema', 'schematron', 'icao_opmet', 'comprehensive'",
        examples=["basic", "comprehensive"],
    )
    stop_on_error: bool = Field(default=False, description="Stop processing on first error")
    bulletin_id: str | None = Field(
        default=None,
        description="Optional bulletin identifier to associate with the request",
        examples=["SAAA00"],
    )
    issuing_center: str | None = Field(
        default=None,
        description="Optional issuing centre ICAO location indicator",
        examples=["KWBC"],
    )
    preview: bool = Field(
        default=False,
        description="Soft-preview: best-effort IWXXM with failure spans on partial convert",
    )
    product: str | None = Field(
        default=None,
        description="TAC product id (METAR, SPECI, TAF, …); defaults to form/auto-detect when omitted",
    )
    profile: str | None = Field(
        default=None,
        description="Deprecated - use semantic_profile (use canonical ids; annex3/iwxxm_us aliases removed)",
    )
    semantic_profile: str | None = Field(
        default=None,
        description="Semantic profile id (e.g. ICAO_2025, US_FAA_NWS, CA_ECCC, AU_BOM, NZ_CAA_MET, or thin/compat nationals such as UK_METOFFICE)",
    )
    exchange_profile: str | None = Field(
        default=None,
        description="Exchange packaging profile (e.g. GLOBAL_AFS); ignored on convert-only",
    )
    report_variant: str | None = Field(
        default=None,
        description="Optional profile-scoped report variant within the selected product family (e.g. LWIS under CA_ECCC + METAR)",
    )
    preset_id: str | None = Field(
        default=None,
        description="Deprecated on convert. Rejected. Use conversion_library_id.",
    )
    overlay_id: str | None = Field(
        default=None,
        description="Deprecated on convert. Rejected.",
    )
    conversion_library_id: str | None = Field(
        default=None,
        description="Conversion library asset id (resolves engine profile)",
    )
    tac_validation_library_id: str | None = Field(
        default=None,
        description="TAC validation library asset id",
    )
    iwxxm_validation_library_id: str | None = Field(
        default=None,
        description="IWXXM validation library asset id",
    )
    dissemination_library_id: str | None = Field(
        default=None,
        description="Dissemination library asset id",
    )
    decoding_library_id: str | None = Field(
        default=None,
        description="Decoding library asset id",
    )
    extensions: list[str] | None = Field(
        default=None,
        description="Optional national extension tokens (e.g. IWXXM_CA for full Canadian validate stack)",
        examples=[["IWXXM_CA"]],
    )
    exchange_output: bool | None = Field(
        default=None,
        description=("When true with semantic_profile=CA_ECCC, wrap convert output in MSC COLLECT envelope"),
    )
    propagate_residuals_to_remarks: bool | None = Field(
        default=None,
        description=(
            "When true, append decode residual token text into remarks / humanReadableText "
            "when the profile supports that emit path; annex3 documents no XML target. "
            "Omitted uses the profile default (annex3 / ICAO_2025 off)."
        ),
    )
