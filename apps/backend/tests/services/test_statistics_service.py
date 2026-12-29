"""
Tests for the statistics logging service.
"""

from datetime import UTC, datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from src.schemas.icao_opmet import TranslationStatus
from src.services.statistics import StatisticsService


@pytest.fixture
def mock_db_session():
    """Mock SQLAlchemy async session."""
    session = AsyncMock()
    session.add = MagicMock()
    session.commit = AsyncMock()
    session.execute = AsyncMock()
    session.close = AsyncMock()
    return session


@pytest.fixture
def statistics_service():
    """Create a statistics service instance."""
    return StatisticsService()


@pytest.mark.asyncio
class TestLogTranslation:
    """Test translation logging."""

    async def test_log_successful_translation(self, statistics_service):
        """Test logging a successful translation."""
        import uuid

        user_id = str(uuid.uuid4())
        mock_session = AsyncMock()
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()

        # Create a proper async context manager mock
        mock_get_session_cm = AsyncMock()
        mock_get_session_cm.__aenter__ = AsyncMock(return_value=mock_session)
        mock_get_session_cm.__aexit__ = AsyncMock(return_value=None)

        with patch("src.services.statistics.get_db_session", return_value=mock_get_session_cm):
            translation_id = await statistics_service.log_translation(
                tac_message="METAR KJFK 131051Z 18012KT 10SM FEW250",
                iwxxm_version="2025-2",
                icao_airport_code="KJFK",
                translation_status=TranslationStatus.SUCCESS,
                translation_duration_ms=125,
                iwxxm_output="<?xml version='1.0'?>...",
                validation_layers_passed=None,
                validation_errors=None,
                user_id=user_id,
            )

            # Should return a UUID string (logged successfully)
            assert isinstance(translation_id, str)
            # Session should have added and committed
            mock_session.add.assert_called_once()
            mock_session.commit.assert_called_once()

    async def test_log_failed_translation(self, statistics_service):
        """Test logging a failed translation."""
        import uuid

        user_id = str(uuid.uuid4())
        mock_session = AsyncMock()
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()

        # Create a proper async context manager mock
        mock_get_session_cm = AsyncMock()
        mock_get_session_cm.__aenter__ = AsyncMock(return_value=mock_session)
        mock_get_session_cm.__aexit__ = AsyncMock(return_value=None)

        with patch("src.services.statistics.get_db_session", return_value=mock_get_session_cm):
            translation_id = await statistics_service.log_translation(
                tac_message="METAR INVALID 131051Z",
                iwxxm_version="2025-2",
                icao_airport_code=None,
                translation_status=TranslationStatus.FAILED,
                translation_duration_ms=50,
                iwxxm_output=None,
                validation_layers_passed=None,
                validation_errors={"error": "Invalid airport code"},
                user_id=user_id,
            )

            # Should return a UUID string or None on error
            assert isinstance(translation_id, (str, type(None)))
            # Session should have been used
            mock_session.add.assert_called_once()
            mock_session.commit.assert_called_once()

    async def test_auto_detect_icao_region(self, statistics_service):
        """Test automatic ICAO region detection."""
        import uuid

        user_id = str(uuid.uuid4())
        mock_session = AsyncMock()
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()

        # Create a proper async context manager mock
        mock_get_session_cm = AsyncMock()
        mock_get_session_cm.__aenter__ = AsyncMock(return_value=mock_session)
        mock_get_session_cm.__aexit__ = AsyncMock(return_value=None)

        with (
            patch("src.services.statistics.get_db_session", return_value=mock_get_session_cm),
            patch("src.services.statistics.get_icao_region") as mock_get_region,
        ):
            mock_get_region.return_value = "NAM"

            await statistics_service.log_translation(
                tac_message="METAR KJFK 131051Z",
                iwxxm_version="2025-2",
                icao_airport_code="KJFK",
                translation_status=TranslationStatus.SUCCESS,
                translation_duration_ms=100,
                iwxxm_output="<xml>",
                validation_layers_passed=None,
                validation_errors=None,
                user_id=user_id,
            )

            mock_get_region.assert_called_once_with("KJFK")
            mock_session.add.assert_called_once()
            mock_session.commit.assert_called_once()
