"""Unit tests for aviation weather API client."""

from unittest.mock import AsyncMock, Mock, patch

import httpx
import pytest
from src.clients.aviation_weather_client import AviationWeatherClient


@pytest.mark.unit
@pytest.mark.asyncio
class TestAviationWeatherClient:
    """Unit tests for AviationWeatherClient."""

    async def test_context_manager(self):
        """Test async context manager."""
        async with AviationWeatherClient() as client:
            assert client._client is not None
            assert isinstance(client._client, httpx.AsyncClient)


if __name__ == "__main__":
    pytest.main([__file__, "-v", "-m", "unit and asyncio"])
