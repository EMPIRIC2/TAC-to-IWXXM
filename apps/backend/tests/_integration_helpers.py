"""Integration test helpers for METAR→IWXXM conversion validation via live API.

Provides utilities for:
- Fetching live METAR data from Aviation Weather Service
- Converting METAR TAC to IWXXM
- Comparing converted vs reference IWXXM from API
- Generating comparison reports

Can be used standalone or integrated into test fixtures.
"""

import asyncio
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

from src.clients.aviation_weather_client import AviationWeatherClient
from src.models.public_api import IwxxmVersion, ValidateRequest, ValidateResponse
from src.services.validate_document import validate_document

from tac2iwxxm import convert

# METARs fetched once from aviationweather.gov and committed, so tests need no network.
GENERATED_SAMPLES = Path(__file__).resolve().parents[3] / "data" / "_test-data" / "generated-tests"


def convert_tac(tac: str, iwxxm_version: IwxxmVersion = "2025-2") -> str:
    """Convert one METAR or SPECI and return the document."""
    result = convert(tac, product=tac.split()[0], iwxxm_version=iwxxm_version)
    assert result.ok, [issue.message for issue in result.issues]
    assert result.xml
    return result.xml


def convert_and_validate(tac: str, iwxxm_version: IwxxmVersion = "2025-2") -> tuple[str, ValidateResponse]:
    """Convert one METAR or SPECI, then run every check of ``POST /validate`` on the document."""
    xml = convert_tac(tac, iwxxm_version)
    return xml, validate_document(ValidateRequest(iwxxm=xml, iwxxm_version=iwxxm_version))


@dataclass
class IntegrationTestResult:
    """Result from an integration test comparison."""

    station_id: str
    status: str  # "PASS", "FAIL", "ERROR"
    raw_tac: str | None = None
    converted_iwxxm: str | None = None
    reference_iwxxm: str | None = None
    errors: list = None
    conversion_error: str | None = None

    def __post_init__(self):
        if self.errors is None:
            self.errors = []


class IntegrationTestHelper:
    """Helper for running integration tests against live Aviation Weather API."""

    def __init__(self, mock_client=None):
        """Initialize helper.

        Args:
            mock_client: Optional mock AviationWeatherClient for testing.
                        If None, uses real API.
        """
        self.client = mock_client

    async def test_station_conversion(self, station_id: str, hours: int = 1) -> IntegrationTestResult:
        """Test METAR conversion for a single station against live API.

        Args:
            station_id: ICAO station identifier (e.g., "KORD")
            hours: Hours back to search for METAR data

        Returns:
            IntegrationTestResult with conversion and comparison details
        """
        result = IntegrationTestResult(station_id=station_id, status="ERROR")

        try:
            # Fetch METAR data from Aviation Weather API
            async with self.client or AviationWeatherClient() as client:
                metar_data = await client.fetch_metar_batch([station_id], hours)

            if not metar_data or station_id not in metar_data:
                result.errors.append(f"No METAR data found for {station_id}")
                return result

            raw_tac, reference_iwxxm = metar_data[station_id]
            result.raw_tac = raw_tac

            if not raw_tac:
                result.errors.append("No raw TAC data from API")
                return result

            # Convert METAR TAC to IWXXM
            try:
                converted_iwxxm = convert_tac(raw_tac)
                result.converted_iwxxm = converted_iwxxm
            except Exception as e:
                result.conversion_error = str(e)
                result.errors.append(f"Conversion failed: {e}")
                return result

            # Store reference for comparison
            result.reference_iwxxm = reference_iwxxm

            # Compare if both available
            if converted_iwxxm and reference_iwxxm:
                # Comparison logic would go here
                # For now, mark as ready for comparison
                result.status = "READY_FOR_COMPARISON"
            else:
                if not reference_iwxxm:
                    result.errors.append("No reference IWXXM from API")
                result.status = "INCOMPLETE" if converted_iwxxm else "ERROR"

        except Exception as e:
            result.errors.append(f"Test error: {e!s}")
            result.status = "ERROR"

        return result

    async def test_stations_batch(self, station_ids: list, hours: int = 1) -> dict[str, IntegrationTestResult]:
        """Test METAR conversion for multiple stations.

        Args:
            station_ids: list of ICAO station identifiers
            hours: Hours back to search for METAR data

        Returns: dict mapping station_id → IntegrationTestResult
        """
        results = {}

        for station_id in station_ids:
            result = await self.test_station_conversion(station_id, hours)
            results[station_id] = result

        return results


def run_integration_test_sync(station_id: str, hours: int = 1, mock_client=None) -> IntegrationTestResult:
    """Run a single integration test synchronously.

    Convenience wrapper for pytest fixtures that can't use async.

    Args:
        station_id: ICAO station identifier
        hours: Hours back to search for METAR data
        mock_client: Optional mock AviationWeatherClient

    Returns:
        IntegrationTestResult
    """
    helper = IntegrationTestHelper(mock_client=mock_client)

    # Run async function in event loop
    try:
        loop = asyncio.get_event_loop()
    except RuntimeError:
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)

    try:
        return loop.run_until_complete(helper.test_station_conversion(station_id, hours))
    finally:
        # Don't close loop here - leave it for pytest to manage
        pass
