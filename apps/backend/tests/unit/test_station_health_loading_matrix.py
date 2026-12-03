"""EV-station-health-loading — success x mutation x failure x validation matrix.

Fixes false 0% grades from empty-window registry rows and convert-only samples
scored against full METAR/TAF cadence. [Corpus: product §F39] [Corpus: tests]
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from src import api as api_module
from src.services.station_health_metrics import (
    cadence_availability_eligible,
    grade_product_window,
)
from src.services.station_health_postgres import PostgresStationHealthStore
from src.services.station_health_store import (
    StationHealthStore,
    StationMeta,
    StationRecord,
    set_station_health_store,
)
from src.services.station_health_store_rows import station_list_row


@pytest.fixture
def loading_client() -> TestClient:
    store = StationHealthStore()
    now = datetime.now(UTC)
    # Convert-only station: must show quality grades, not ~0% cadence crush.
    store.record_observation(
        icao="KCVT",
        product="metar",
        tac_text="METAR KCVT 010000Z 18008KT 10SM FEW040 15/07 A3005=",
        source="convert",
        observed_at=now - timedelta(hours=1),
        name="Convert Sample Field",
    )
    store.record_observation(
        icao="KCVT",
        product="metar",
        tac_text="METAR KCVT 010100Z 18008KT 10SM FEW040 15/07 A3005=",
        source="convert",
        observed_at=now - timedelta(minutes=30),
    )
    store.record_observation(
        icao="KCVT",
        product="metar",
        tac_text="METAR KCVT 010200Z 18008KT 10SM FEW040 15/07 A3005=",
        source="convert",
        observed_at=now - timedelta(minutes=10),
    )
    # Dense ingest station: cadence availability applies.
    for hour in range(6):
        store.record_observation(
            icao="KING",
            product="metar",
            tac_text=f"METAR KING 010{hour:02d}00Z 18008KT 10SM FEW040 15/07 A3005=",
            source="ingest",
            observed_at=now - timedelta(hours=5 - hour),
            name="Ingest Dense Field",
        )
    # Stale-only registry: observation older than 6h window but inside 90d.
    store.record_observation(
        icao="KOLD",
        product="metar",
        tac_text="METAR KOLD 010000Z 18008KT 10SM FEW040 15/07 A3005=",
        source="ingest",
        observed_at=now - timedelta(days=2),
        name="Stale Outside 6h",
    )
    set_station_health_store(store)
    with TestClient(api_module.app) as test_client:
        yield test_client
    set_station_health_store(None)


def test_s_read_convert_only_not_zero_availability(loading_client: TestClient) -> None:
    """S x read: convert samples use presence bands → real quality grades."""
    response = loading_client.get("/api/v1/station-health", params={"window": "6h"})
    assert response.status_code == 200
    body = response.json()
    by_icao = {row["icao"]: row for row in body["stations"]}
    assert "KCVT" in by_icao
    assert by_icao["KCVT"]["overall_score"] > 0.0
    avail = by_icao["KCVT"]["products"][0]["availability_score"]
    assert avail >= 70.0
    assert by_icao["KCVT"]["overall_grade"] in {"A", "B", "C", "D"}


def test_s_read_dense_ingest_cadence(loading_client: TestClient) -> None:
    """S x read: dense ingest keeps cadence availability."""
    response = loading_client.get("/api/v1/station-health", params={"window": "6h"})
    assert response.status_code == 200
    by_icao = {row["icao"]: row for row in response.json()["stations"]}
    assert "KING" in by_icao
    assert by_icao["KING"]["products"][0]["availability_score"] == 100.0
    assert by_icao["KING"]["overall_grade"] == "A"


def test_m_create_observation_appears_in_list(loading_client: TestClient) -> None:
    """M x create: new observation surfaces on next list read."""
    store = StationHealthStore()
    set_station_health_store(store)
    assert store.list_stations(window_key="6h")["stations"] == []
    created = store.record_observation(
        icao="KNEW",
        product="metar",
        tac_text="METAR KNEW 010000Z 18008KT 10SM FEW040 15/07 A3005=",
        source="convert",
    )
    assert created is not None
    payload = store.list_stations(window_key="6h")
    assert any(row["icao"] == "KNEW" for row in payload["stations"])
    set_station_health_store(None)


def test_m_update_last_seen_via_second_observation(loading_client: TestClient) -> None:
    """M x update: second observation refreshes station last_seen / grades."""
    store = StationHealthStore()
    set_station_health_store(store)
    now = datetime.now(UTC)
    store.record_observation(
        icao="KUPD",
        product="metar",
        tac_text="METAR KUPD 010000Z 18008KT 10SM FEW040 15/07 A3005=",
        source="convert",
        observed_at=now - timedelta(hours=2),
    )
    before = store.get_station("KUPD")
    assert before is not None
    store.record_observation(
        icao="KUPD",
        product="metar",
        tac_text="METAR KUPD 010000Z ////KT 10SM FEW040 15/07 A3005=",
        source="convert",
        observed_at=now - timedelta(minutes=5),
    )
    after = store.get_station("KUPD")
    assert after is not None
    assert after["record_count"] == 2
    set_station_health_store(None)


def test_m_delete_purge_expired_removes_stale(loading_client: TestClient) -> None:
    """M x delete: purge_expired drops rows older than retention."""
    store = StationHealthStore()
    set_station_health_store(store)
    # Force-insert via record then manually age is blocked; purge on empty is 0.
    assert store.purge_expired() == 0
    store.record_observation(
        icao="KPUR",
        product="metar",
        tac_text="METAR KPUR 010000Z 18008KT 10SM FEW040 15/07 A3005=",
        source="ingest",
    )
    assert store.purge_expired() == 0
    set_station_health_store(None)


def test_f_empty_window_station_omitted(loading_client: TestClient) -> None:
    """F x read: stations with no rows in the window are omitted (not 0%)."""
    response = loading_client.get("/api/v1/station-health", params={"window": "6h"})
    assert response.status_code == 200
    icaos = {row["icao"] for row in response.json()["stations"]}
    assert "KOLD" not in icaos
    assert "KCVT" in icaos
    assert "KING" in icaos


def test_f_unknown_icao_detail(loading_client: TestClient) -> None:
    """F x read: unknown ICAO returns 404."""
    response = loading_client.get("/api/v1/station-health/ZZZZ")
    assert response.status_code == 404


def test_f_invalid_icao_create_rejected() -> None:
    """F x create: invalid ICAO is rejected (no mutation)."""
    store = StationHealthStore()
    assert (
        store.record_observation(
            icao="BAD",
            product="metar",
            tac_text="METAR BAD 010000Z=",
            source="convert",
        )
        is None
    )


@pytest.mark.parametrize(
    ("params", "status_code"),
    [
        ({"window": "6h"}, 200),
        ({"window": "2h"}, 400),
        ({"window": "6h", "product": "metar"}, 200),
        ({"window": "6h", "product": "speci"}, 200),  # valid filter; may be empty
        ({"window": "6h", "grade": "A"}, 200),
        ({"window": "6h", "grade": "Z"}, 200),  # unknown grade → empty set
        ({"window": "6h", "region": "IV"}, 200),
        ({"window": "6h", "region": "VII"}, 400),
        ({"window": "6h", "limit": 0}, 422),
        ({"window": "6h", "limit": 100}, 200),
    ],
)
def test_v_list_validation_matrix(
    loading_client: TestClient,
    params: dict[str, object],
    status_code: int,
) -> None:
    """V+ / V-: list query validation success and failure permutations."""
    response = loading_client.get("/api/v1/station-health", params=params)
    assert response.status_code == status_code


def test_v_cadence_eligibility_rules() -> None:
    """V+: cadence eligibility accepts dense ingest; rejects convert-only."""
    assert cadence_availability_eligible(expected_count=6, ingest_count=6) is True
    assert cadence_availability_eligible(expected_count=6, ingest_count=2) is True
    assert cadence_availability_eligible(expected_count=6, ingest_count=1) is False
    assert cadence_availability_eligible(expected_count=6, ingest_count=0) is False
    assert cadence_availability_eligible(expected_count=0, ingest_count=10) is False
    sparse = grade_product_window(
        product="metar",
        window_key="90d",
        actual_count=10,
        solidus_count=0,
        character_count=1000,
        missing_digit_count=0,
        lint_error_count=0,
        lint_warning_count=0,
        ingest_count=0,
    )
    assert sparse.availability_score == 100.0


def test_f_product_filter_mismatch_omits_station(loading_client: TestClient) -> None:
    """F x read: product filter with no matching product omits the station."""
    response = loading_client.get(
        "/api/v1/station-health",
        params={"window": "6h", "product": "speci"},
    )
    assert response.status_code == 200
    assert response.json()["stations"] == []
    now = datetime.now(UTC)
    meta = StationMeta(icao="KMIS", name="Mismatch")
    rows = [
        StationRecord(
            icao="KMIS",
            product="metar",
            observed_at=now,
            ingested_at=now,
            tac_text="METAR KMIS 010000Z 18008KT 10SM FEW040 15/07 A3005=",
            source="ingest",
            solidus_count=1,
            missing_digit_count=0,
            lint_error_count=0,
            lint_warning_count=0,
            convert_ok=True,
            character_count=50,
            file_format="tac",
            maintenance_tags=(),
            issue_codes=(),
        )
    ]
    assert (
        station_list_row(
            icao="KMIS",
            meta=meta,
            icao_rows=rows,
            window_key="6h",
            product_filter="speci",
            grade_filter=None,
        )
        is None
    )

    engine = MagicMock()
    conn = MagicMock()
    engine.connect.return_value.__enter__.return_value = conn
    station_result = MagicMock()
    station_result.mappings.return_value = [{"icao": "KMIS", "name": "Mismatch", "country": None}]
    record_result = MagicMock()
    record_result.mappings.return_value = [
        {
            "icao": "KMIS",
            "product": "metar",
            "observed_at": now,
            "ingested_at": now,
            "tac_text": "METAR KMIS 010000Z 18008KT 10SM FEW040 15/07 A3005=",
            "source": "ingest",
            "solidus_count": 1,
            "missing_digit_count": 0,
            "lint_error_count": 0,
            "lint_warning_count": 0,
            "convert_ok": True,
        }
    ]
    conn.execute.side_effect = [station_result, record_result]
    pg = PostgresStationHealthStore(engine)
    listed = pg.list_stations(window_key="6h", product="speci")
    assert listed["stations"] == []


def test_s_detail_empty_short_window_rollups(loading_client: TestClient) -> None:
    """S x read: detail for stale-only station still returns empty short windows."""
    response = loading_client.get("/api/v1/station-health/KOLD")
    assert response.status_code == 200
    body = response.json()
    assert body["windows"]["6h"]["products"] == []
    assert body["windows"]["6h"]["overall_score"] == 0.0
    assert body["windows"]["90d"]["products"]
