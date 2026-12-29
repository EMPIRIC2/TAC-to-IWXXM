"""
ICAO OPMET Data Exchange Guidelines (Section 7) - Translation Statistics Schemas.

Implements data models for tracking translation centre statistics as per
ICAO Doc 10003 - Manual on the Digital Exchange of Aeronautical Meteorological Information.
"""

from datetime import datetime
from enum import StrEnum
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class ICAORegion(StrEnum):
    """ICAO Regional Offices as per user decision 3."""

    AFI = "AFI"  # Africa-Indian Ocean
    APAC = "APAC"  # Asia Pacific
    ESAF = "ESAF"  # Eastern and Southern African
    EUR = "EUR"  # European
    MID = "MID"  # Middle East
    NAM = "NAM"  # North American
    NAT = "NAT"  # North Atlantic
    SAM = "SAM"  # South American
    WAFR = "WAFR"  # West African


class TranslationStatus(StrEnum):
    """Status of TAC to IWXXM translation."""

    SUCCESS = "success"
    PARTIAL = "partial"  # Translation completed with warnings
    FAILED = "failed"
    VALIDATION_ERROR = "validation_error"


class ValidationLayer(StrEnum):
    """7-layer IWXXM validation stages."""

    AIRPORT_ICAO = "AIRPORT_ICAO"
    TAC_SYNTAX = "TAC_SYNTAX"
    XML_WELLFORMED = "XML_WELLFORMED"
    XML_SCHEMA = "XML_SCHEMA"
    SCHEMATRON = "SCHEMATRON"
    GML_REFERENCES = "GML_REFERENCES"
    WMO_CODELISTS = "WMO_CODELISTS"


class TranslationRecord(BaseModel):
    """
    Individual translation record for ICAO OPMET statistics.

    Captures metadata about each TAC→IWXXM translation performed by the centre.
    Supports indefinite retention as per user decision 1.


    Attributes
    ----------
    _ : object
        See implementation.
    """

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "translation_id": "550e8400-e29b-41d4-a716-446655440000",
                "timestamp": "2026-02-13T10:30:00Z",
                "icao_airport_code": "KJFK",
                "icao_region": "NAM",
                "tac_message": "METAR KJFK 131051Z 31008KT 10SM FEW250 M04/M17 A3034",
                "iwxxm_version": "2025-2",
                "translation_status": "success",
                "validation_layers_passed": ["AIRPORT_ICAO", "TAC_SYNTAX", "XML_WELLFORMED", "XML_SCHEMA"],
                "translation_duration_ms": 245,
                "user_id": "auth-user-123",
            }
        }
    )

    # Primary identifiers
    translation_id: str = Field(..., description="Unique UUID for this translation")
    timestamp: datetime = Field(..., description="Translation completion timestamp (ISO 8601)")

    # Airport and region
    icao_airport_code: str = Field(..., description="ICAO 4-letter airport identifier", min_length=4, max_length=4)
    icao_region: ICAORegion = Field(..., description="ICAO regional office jurisdiction")

    # Input/Output
    tac_message: str = Field(..., description="Original TAC METAR message")
    iwxxm_version: str = Field(..., description="Target IWXXM version (2025-2 or 2023-1)")
    iwxxm_output: str | None = Field(default=None, description="Generated IWXXM XML (null if translation failed)")

    # Translation result
    translation_status: TranslationStatus = Field(..., description="Overall translation outcome")
    validation_layers_passed: list[ValidationLayer] = Field(
        default_factory=list, description="Validation layers successfully passed"
    )
    validation_errors: dict[str, Any] | None = Field(default=None, description="Validation errors by layer (if any)")

    # Performance metrics
    translation_duration_ms: int = Field(..., description="Translation processing time in milliseconds", ge=0)

    # User context
    user_id: str | None = Field(default=None, description="Authenticated user ID (Supabase UUID)")
    session_id: str | None = Field(default=None, description="User session identifier")

    # Translation Centre metadata
    translation_centre_designator: str = Field(
        default="NOAA-MDL", description="Translation centre designator (ICAO location indicator)"
    )
    bulletin_reception_time: datetime | None = Field(
        default=None, description="Original bulletin reception time (if applicable)"
    )
    bulletin_id: str | None = Field(default=None, description="WMO bulletin identifier (if applicable)")
