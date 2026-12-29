"""Station health success / failure / validation / mutation filter matrix.

Covers live-store grades for the 90-day window, WMO region assignment, and
the window and icao filters.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from src import api as api_module
from src.services.station_health_store import (
    StationHealthStore,
    set_station_health_store,
)


@pytest.fixture
def live_store_client() -> TestClient:
    """Seed a multi-region in-memory store that stands in for live ingest data."""
    store = StationHealthStore()
    now = datetime.now(UTC)
    # Recent METAR - Region IV (US)
    store.record_observation(
        icao="KJFK",
        product="metar",
        tac_text="METAR KJFK 010000Z 18008KT 10SM FEW040 15/07 A3005=",
        source="ingest",
        observed_at=now - timedelta(hours=1),
        name="John F Kennedy International",
    )
    # Older METAR still inside 90d - Region IV
    store.record_observation(
        icao="KJFK",
        product="metar",
        tac_text="METAR KJFK 150000Z 18008KT 10SM FEW040 15/07 A3005=",
        source="ingest",
        observed_at=now - timedelta(days=45),
    )
    # Region VI
    store.record_observation(
        icao="EGLL",
        product="metar",
        tac_text="METAR EGLL 010000Z 27010KT 9999 FEW020 12/08 Q1013=",
        source="ingest",
        observed_at=now - timedelta(hours=2),
        name="London Heathrow",
    )
    # Region V TAF
    store.record_observation(
        icao="YSSY",
        product="taf",
        tac_text="TAF YSSY 010000Z 0100/0206 25010KT P6SM FEW020=",
        source="convert",
        observed_at=now - timedelta(hours=3),
        name="Sydney Kingsford Smith",
    )
    # Outside 90d - must not affect 90d grades
    store.record_observation(
        icao="RJTT",
        product="metar",
        tac_text="METAR RJTT 010000Z 36005KT 9999 FEW030 18/10 Q1015=",
        source="ingest",
        observed_at=now - timedelta(days=120),
        name="Tokyo Haneda",
    )
    set_station_health_store(store)
    with TestClient(api_module.app) as test_client:
        yield test_client
    set_station_health_store(None)


WINDOWS = ("6h", "1d", "30d", "90d")


@pytest.mark.parametrize("window", WINDOWS)
def test_read_query_windows(live_store_client: TestClient, window: str) -> None:
    response = live_store_client.get("/api/v1/station-health", params={"window": window, "limit": 500})
    assert response.status_code == 200
    body = response.json()
    assert body["window"] == window
    assert body["stations"]
    for row in body["stations"]:
        assert row["wmo_region"] in {"I", "II", "III", "IV", "V", "VI", "unknown"}


def test_success_90d_returns_grades_and_regions(live_store_client: TestClient) -> None:
    response = live_store_client.get(
        "/api/v1/station-health",
        params={"window": "90d", "limit": 500},
    )
    assert response.status_code == 200
    body = response.json()
    by_icao = {row["icao"]: row for row in body["stations"]}
    assert "KJFK" in by_icao
    assert by_icao["KJFK"]["wmo_region"] == "IV"
    assert by_icao["KJFK"]["overall_grade"] in {"A", "B", "C", "D", "F"}
    assert "EGLL" in by_icao
    assert by_icao["EGLL"]["wmo_region"] == "VI"
    # RJTT observation is older than retention (rejected on write) or outside
    # the window → omitted from the list (no phantom F / 0% rows).
    assert "RJTT" not in by_icao


def test_failure_invalid_window_and_removed_filters(live_store_client: TestClient) -> None:
    bad_window = live_store_client.get("/api/v1/station-health", params={"window": "2h"})
    assert bad_window.status_code == 400
    assert "Window" in bad_window.json()["message"]
    for name in ("region", "product", "q"):
        removed = live_store_client.get("/api/v1/station-health", params={"window": "6h", name: "x"})
        assert removed.status_code == 422
        assert removed.json()["message"] == f"Unknown input: {name}"


def test_icao_filter_changes_result_set(live_store_client: TestClient) -> None:
    base = live_store_client.get("/api/v1/station-health", params={"window": "90d"}).json()
    narrowed = live_store_client.get("/api/v1/station-health", params={"window": "90d", "icao": "EGLL"}).json()
    assert {"KJFK", "EGLL"} <= {row["icao"] for row in base["stations"]}
    assert [row["icao"] for row in narrowed["stations"]] == ["EGLL"]


def test_empty_store_failure_mode_is_empty_not_crash() -> None:
    set_station_health_store(StationHealthStore())
    try:
        with TestClient(api_module.app) as client:
            response = client.get(
                "/api/v1/station-health",
                params={"window": "90d", "limit": 5000},
            )
        assert response.status_code == 200
        body = response.json()
        assert body["stations"] == []
        assert body["summary"]["station_count"] == 0
    finally:
        set_station_health_store(None)
