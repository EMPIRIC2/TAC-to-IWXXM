"""
Translation Statistics Service.

Logs translation operations to PostgreSQL for ICAO OPMET compliance.
Implements indefinite retention policy (User Decision 1).
"""

import logging
import re
import uuid
from collections.abc import Sequence
from datetime import UTC, datetime
from typing import Any

from ..config.icao_opmet import get_icao_region, should_log_statistics
from ..models.orm import TranslationStatisticsModel
from ..schemas.icao_opmet import TranslationStatus, ValidationLayer
from ..schemas.validation import ValidationLayer as RuntimeValidationLayer
from ..utilities.observability import record_translation_metric
from .database import get_db_session

logger = logging.getLogger(__name__)

_ICAO_FALLBACK_CODE = "ZZZZ"
_ICAO_PATTERN = re.compile(r"^[A-Z0-9]{4}$")


def _normalize_icao_code(icao_airport_code: str | None) -> str:
    """
    Internal helper ``_normalize_icao_code``.

    Parameters
    ----------
    icao_airport_code : object
        Argument ``icao_airport_code``.

    Returns
    -------
    object
        Return value.
    """
    if isinstance(icao_airport_code, str):
        candidate = icao_airport_code.strip().upper()
        if _ICAO_PATTERN.match(candidate):
            return candidate
    return _ICAO_FALLBACK_CODE


def _translation_status_value(status: TranslationStatus | str) -> str:
    """
    Internal helper ``_translation_status_value``.

    Parameters
    ----------
    status : object
        Argument ``status``.

    Returns
    -------
    object
        Return value.
    """
    if isinstance(status, TranslationStatus):
        return status.value
    return status


class StatisticsService:
    """
    Service for logging and querying translation statistics.

    Attributes
    ----------
    _ : object
        See implementation.
    """

    @staticmethod
    async def log_translation(
        tac_message: str,
        iwxxm_version: str,
        icao_airport_code: str | None,
        translation_status: TranslationStatus | str,
        translation_duration_ms: float | int,
        iwxxm_output: str | None = None,
        validation_layers_passed: Sequence[ValidationLayer | RuntimeValidationLayer | str] | None = None,
        validation_errors: dict[str, Any] | None = None,
        user_id: str | None = None,
        session_id: str | None = None,
        bulletin_reception_time: datetime | None = None,
        bulletin_id: str | None = None,
    ) -> str | None:
        """
        Log a translation operation to the database.

        Returns
        -------
            Translation UUID if logged successfully, None otherwise

        Parameters
        ----------
        tac_message : object
            Original METAR TAC message
        iwxxm_version : object
            Target IWXXM version (2025-2 or 2023-1)
        icao_airport_code : object
            4-letter ICAO airport identifier
        translation_status : object
            Translation outcome status
        translation_duration_ms : object
            Processing time in milliseconds
        iwxxm_output : object
            Generated IWXXM XML (None if failed)
        validation_layers_passed : object
            List of passed validation layers
        validation_errors : object
            Detailed validation errors by layer
        user_id : object
            Authenticated user ID (Supabase UUID)
        session_id : object
            User session identifier
        bulletin_reception_time : object
            Original bulletin reception time
        bulletin_id : object
            WMO bulletin identifier

        Returns
        -------
        object
            Translation UUID if logged successfully, None otherwise
        """
        if not should_log_statistics():
            logger.debug("Statistics logging disabled")
            return None

        try:
            # Generate unique translation ID
            translation_id = uuid.uuid4()
            timestamp = datetime.now(UTC).replace(tzinfo=None)
            normalized_icao_code = _normalize_icao_code(icao_airport_code)
            if normalized_icao_code != (icao_airport_code or ""):
                logger.warning(
                    "Invalid airport code %r normalized to fallback %s",
                    icao_airport_code,
                    _ICAO_FALLBACK_CODE,
                )

            # Determine ICAO region
            try:
                icao_region = get_icao_region(normalized_icao_code)
            except ValueError as e:
                logger.warning(f"Invalid airport code {normalized_icao_code}: {e}, defaulting to NAM")
                icao_region = "NAM"

            # Convert validation layers to strings
            validation_layer_strings = [
                layer.value if isinstance(layer, (ValidationLayer, RuntimeValidationLayer)) else str(layer)
                for layer in (validation_layers_passed or [])
            ]

            translation_status_value = _translation_status_value(translation_status)

            # Create ORM model instance
            record = TranslationStatisticsModel(
                translation_id=translation_id,
                translation_timestamp=timestamp,
                icao_airport_code=normalized_icao_code,
                icao_region=icao_region,
                tac_message=tac_message,
                iwxxm_version=iwxxm_version,
                iwxxm_output=iwxxm_output,
                translation_status=translation_status_value,
                validation_layers_passed=validation_layer_strings if validation_layer_strings else None,
                validation_errors=validation_errors,
                translation_duration_ms=round(translation_duration_ms),
                user_id=uuid.UUID(user_id) if user_id and len(user_id) == 36 else user_id,
                session_id=session_id,
                bulletin_reception_time=bulletin_reception_time,
                bulletin_id=bulletin_id,
            )

            # Insert into database
            try:
                async with get_db_session() as session:
                    session.add(record)
                    await session.commit()
            except Exception as commit_error:
                logger.error(f"Failed to commit translation statistics to database: {commit_error}")
                # Don't re-raise - allow translation to continue even if logging fails
                return None

            logger.info(
                f"Logged translation {translation_id} for {normalized_icao_code} ({icao_region}, {translation_status_value})"
            )
            record_translation_metric(
                status=translation_status_value,
                iwxxm_version=iwxxm_version,
                icao_region=icao_region,
                duration_ms=round(translation_duration_ms),
            )
            return str(translation_id)

        except Exception as e:
            logger.error(f"Failed to log translation statistics: {e}", exc_info=True)
            return None


# Singleton instance
statistics_service = StatisticsService()
