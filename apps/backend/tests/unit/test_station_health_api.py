"""TC-SH-001 / TC-SH-002 - public station-health HTTP API."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from src import api as api_module
from src.services.station_health_store import (
    StationHealthStore,
    set_station_health_store,
)


@pytest.fixture
def client() -> TestClient:
    store = StationHealthStore()
    store.record_observation(
        icao="KJFK",
        product="metar",
        tac_text="METAR KJFK 010000Z 18008KT 10SM FEW040 15/07 A3005=",
        source="ingest",
        name="John F Kennedy International",
    )
    store.record_observation(
        icao="KJFK",
        product="metar",
        tac_text="METAR KJFK 010100Z 18008KT 10SM FEW040 15/07 A3005=",
        source="ingest",
    )
    store.record_observation(
        icao="KLAX",
        product="taf",
        tac_text="TAF KLAX 010000Z 0100/0206 25010KT P6SM FEW020=",
        source="convert",
        name="Los Angeles International",
    )
    set_station_health_store(store)
    with TestClient(api_module.app) as test_client:
        yield test_client
    set_station_health_store(None)


@pytest.mark.parametrize(
    ("path", "params", "status_code", "checks"),
    [
        (
            "/api/v1/station-health",
            {"window": "6h"},
            200,
            ("list_has_kjfk", "summary_nonzero"),
        ),
        (
            "/api/v1/station-health",
            {"window": "1d", "icao": "KJFK"},
            200,
            ("list_has_kjfk",),
        ),
        (
            "/api/v1/station-health",
            {"window": "30d", "limit": 1},
            200,
            ("list_limited",),
        ),
    ],
)
def test_tc_sh_001_success_paths(
    client: TestClient,
    path: str,
    params: dict[str, object],
    status_code: int,
    checks: tuple[str, ...],
) -> None:
    response = client.get(path, params=params or None)
    assert response.status_code == status_code
    body = response.json()
    if "list_has_kjfk" in checks:
        assert any(row["icao"] == "KJFK" for row in body["stations"])
        assert body["stations"][0]["overall_grade"] in {"A", "B", "C", "D", "F"}
    if "summary_nonzero" in checks:
        assert body["summary"]["station_count"] >= 1
    if "list_limited" in checks:
        assert len(body["stations"]) <= 1


@pytest.mark.parametrize(
    ("path", "params", "status_code", "detail_substr"),
    [
        ("/api/v1/station-health", {"window": "2h"}, 400, "Window"),
        ("/api/v1/station-health", {"window": "99d"}, 400, "Window"),
        ("/api/v1/station-health", {"window": "6h", "region": "IV"}, 422, "Unknown input: region"),
    ],
)
def test_tc_sh_002_failure_paths(
    client: TestClient,
    path: str,
    params: dict[str, object],
    status_code: int,
    detail_substr: str,
) -> None:
    response = client.get(path, params=params or None)
    assert response.status_code == status_code
    assert detail_substr in response.json()["message"]
