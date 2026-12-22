"""Statistics logging and database setup with a mocked session.

Query, region, and webhook behaviour is covered by ``tests/unit/test_statistics_service_unit.py``
and ``tests/infrastructure/test_webhooks_service.py``. [Corpus: tests]
"""

import uuid
from unittest.mock import AsyncMock, MagicMock, patch

from src.schemas.icao_opmet import TranslationStatus
from src.services.database import get_database_url, init_db_engine
from src.services.statistics import StatisticsService


async def test_db_engine_initializes():
    """The engine is built from the configured URL."""
    engine = MagicMock()
    with (
        patch("src.services.database.create_async_engine", return_value=engine) as create,
        patch("src.services.database.get_database_url", return_value="postgresql+asyncpg://localhost/test"),
    ):
        assert await init_db_engine() is engine
    create.assert_called_once()


async def test_log_translation_creates_record():
    """Logging a translation adds one record and commits it."""
    session = AsyncMock()
    session.add = MagicMock()
    context = AsyncMock()
    context.__aenter__.return_value = session
    context.__aexit__.return_value = None

    with patch("src.services.statistics.get_db_session", return_value=context):
        await StatisticsService().log_translation(
            tac_message="METAR KJFK 131051Z 18012KT 10SM FEW250",
            iwxxm_version="2025-2",
            icao_airport_code="KJFK",
            translation_status=TranslationStatus.SUCCESS,
            translation_duration_ms=125,
            iwxxm_output="<?xml...>",
            validation_layers_passed=None,
            validation_errors=None,
            user_id=str(uuid.uuid4()),
        )

    session.add.assert_called_once()
    session.commit.assert_called_once()


def test_database_url_configuration():
    """DATABASE_URL sets the connection."""
    with patch.dict("os.environ", {"DATABASE_URL": "postgresql://test@localhost/db"}):
        assert "test@localhost/db" in get_database_url()
