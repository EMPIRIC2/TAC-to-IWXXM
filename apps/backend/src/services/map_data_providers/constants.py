"""AWC and OurAirports URLs for Live map data providers ([Corpus: data-integrations])."""

from __future__ import annotations

AWC_DATA_API_BASE = "https://aviationweather.gov/api/data"
AWC_METAR_URL = f"{AWC_DATA_API_BASE}/metar"
AWC_TAF_URL = f"{AWC_DATA_API_BASE}/taf"
AWC_BULK_METAR_GZ_URL = "https://aviationweather.gov/data/cache/metars.cache.csv.gz"
AWC_STATIONS_GZ_URL = "https://aviationweather.gov/data/cache/stations.cache.json.gz"
OURAIRPORTS_RUNWAYS_URL = "https://davidmegginson.github.io/ourairports-data/runways.csv"

DEFAULT_AWC_API_TTL_SEC = 240
DEFAULT_BULK_METAR_TTL_SEC = 300
DEFAULT_STATIONS_TTL_SEC = 86_400
DEFAULT_RUNWAYS_TTL_SEC = 86_400
