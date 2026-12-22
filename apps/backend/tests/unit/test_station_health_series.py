"""TC-SH-020 - per-station Tier 1 series route and ``build_station_series``."""

from __future__ import annotations

from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from src import api as api_module
from src.services.station_health_postgres import PostgresStationHealthStore
from src.services.station_health_schedule import clear_schedule_cache
from src.services.station_health_series import (
    SERIES_METRICS,
    _pick_dimension,
    bucket_starts,
    build_station_series,
    resolve_series_params,
)
from src.services.station_health_store import StationHealthStore, set_station_health_store
from src.services.station_health_types import StationMeta, StationRecord

_NOW = datetime(2026, 12, 8, 12, 30, tzinfo=UTC)

# Templated OpenAPI path this module covers (contract fixture anchor).
_OPENAPI_SERIES_PATH_ANCHORS = ("/api/v1/station-health/{icao}/series",)


def _record(icao: str, observed_at: datetime, *, product: str = "metar", lint_errors: int = 0) -> StationRecord:
    return StationRecord(
        icao=icao,
        product=product,
        observed_at=observed_at,
        ingested_at=observed_at + timedelta(minutes=2),
        tac_text=f"METAR {icao} 010000Z 18008KT 10SM FEW040 15/07 A3005=",
        source="ingest",
        solidus_count=0,
        missing_digit_count=0,
        lint_error_count=lint_errors,
        lint_warning_count=0,
        convert_ok=True,
        character_count=50,
    )


@pytest.mark.parametrize(
    ("metric", "window", "bucket", "expected"),
    [
        ("metar_availability", None, None, ("metar_availability", "30d", "1d")),
        ("taf_timeliness", "6h", None, ("taf_timeliness", "6h", "1h")),
        ("tac_syntax_validity", "1d", None, ("tac_syntax_validity", "1d", "1h")),
        ("iwxxm_xsd_pass", "30d", None, ("iwxxm_xsd_pass", "30d", "1d")),
        ("iwxxm_schematron_pass", "90d", None, ("iwxxm_schematron_pass", "90d", "1d")),
        ("metar_rule_conformance", "6H", "1D", ("metar_rule_conformance", "6h", "1d")),
        ("TAF_RULE_CONFORMANCE", " 1d ", " 1d ", ("taf_rule_conformance", "1d", "1d")),
    ],
)
def test_resolve_series_params_defaults(
    metric: str, window: str | None, bucket: str | None, expected: tuple[str, str, str]
) -> None:
    assert resolve_series_params(metric, window, bucket) == expected


@pytest.mark.parametrize(
    ("metric", "window", "bucket", "match"),
    [
        ("availability", None, None, "metric"),
        ("", None, None, "metric"),
        ("metar_availability", "2h", None, "window"),
        ("metar_availability", "30d", "15m", "bucket"),
        ("metar_availability", "30d", "1h", "bucket"),
        ("metar_availability", "90d", "1h", "bucket"),
    ],
)
def test_resolve_series_params_rejects(metric: str, window: str | None, bucket: str | None, match: str) -> None:
    with pytest.raises(ValueError, match=match):
        resolve_series_params(metric, window, bucket)


def test_series_metrics_are_the_nine_tier1_ids() -> None:
    assert len(SERIES_METRICS) == 9
    assert SERIES_METRICS[0] == "metar_availability"
    assert "taf_rule_conformance" in SERIES_METRICS


@pytest.mark.parametrize(
    ("window_key", "bucket", "count", "first", "last"),
    [
        ("6h", "1h", 6, datetime(2026, 12, 8, 7, tzinfo=UTC), datetime(2026, 12, 8, 12, tzinfo=UTC)),
        ("1d", "1h", 24, datetime(2026, 12, 7, 13, tzinfo=UTC), datetime(2026, 12, 8, 12, tzinfo=UTC)),
        ("30d", "1d", 30, datetime(2026, 11, 9, tzinfo=UTC), datetime(2026, 12, 8, tzinfo=UTC)),
        ("90d", "1d", 90, datetime(2026, 9, 10, tzinfo=UTC), datetime(2026, 12, 8, tzinfo=UTC)),
        ("6h", "1d", 1, datetime(2026, 12, 8, tzinfo=UTC), datetime(2026, 12, 8, tzinfo=UTC)),
    ],
)
def test_bucket_starts_fixed_length(window_key: str, bucket: str, count: int, first: datetime, last: datetime) -> None:
    starts = bucket_starts(window_key, bucket, _NOW)
    assert len(starts) == count
    assert starts[0] == first
    assert starts[-1] == last
    assert starts == sorted(starts)


def test_build_station_series_slices_records_per_bucket() -> None:
    meta = StationMeta(icao="KJFK", name="JFK", country="US")
    records = [
        _record("KJFK", _NOW - timedelta(hours=1, minutes=5)),
        _record("KJFK", _NOW - timedelta(hours=1, minutes=25), lint_errors=1),
        _record("KJFK", _NOW - timedelta(minutes=5)),
        _record("KJFK", _NOW - timedelta(hours=9)),  # outside the 6h window
    ]
    payload = build_station_series(
        meta=meta,
        records=records,
        metric="tac_syntax_validity",
        window_key="6h",
        bucket="1h",
        now=_NOW,
    )
    assert payload["icao"] == "KJFK"
    assert payload["metric"] == "tac_syntax_validity"
    assert payload["window"] == "6h"
    assert payload["bucket"] == "1h"
    assert payload["computed_at"] == "2026-12-08T12:30:00Z"
    points = payload["points"]
    assert len(points) == 6
    assert [p["t"] for p in points][:2] == ["2026-12-08T07:00:00Z", "2026-12-08T08:00:00Z"]
    # Empty buckets keep a fixed slot with n/a band and null score.
    assert points[0] == {
        "t": "2026-12-08T07:00:00Z",
        "score_pct": None,
        "band": "n/a",
        "numerator": 0,
        "denominator": 0,
    }
    # 11:00 bucket has two METARs, one with a lint error.
    assert points[4]["numerator"] == 1
    assert points[4]["denominator"] == 2
    assert points[4]["score_pct"] == 50.0
    assert points[4]["band"] in {"A", "B", "C", "F"}
    # 12:00 (current, partial) bucket has one clean METAR.
    assert points[5]["numerator"] == 1
    assert points[5]["denominator"] == 1
    assert points[5]["score_pct"] == 100.0


_SCHEDULES = Path(__file__).resolve().parents[4] / "config" / "profiles" / "station-health" / "schedules.example.json"


def test_build_station_series_availability_uses_schedule_for_expected_slots(monkeypatch: pytest.MonkeyPatch) -> None:
    # TTPP has a full 24 h hourly schedule in the example registry: an empty
    # bucket still has one expected slot and grades black, not n/a.
    monkeypatch.setenv("STATION_HEALTH_SCHEDULE_PATH", str(_SCHEDULES))
    clear_schedule_cache()
    meta = StationMeta(icao="TTPP", name="Piarco", country="TT")
    payload = build_station_series(
        meta=meta,
        records=[_record("TTPP", _NOW - timedelta(minutes=20))],
        metric="metar_availability",
        window_key="6h",
        bucket="1h",
        now=_NOW,
    )
    points = payload["points"]
    assert points[0]["denominator"] >= 1
    assert points[0]["numerator"] == 0
    assert points[0]["band"] == "black"
    assert points[0]["score_pct"] == 0.0
    assert points[-1]["numerator"] == 1
    clear_schedule_cache()


def test_build_station_series_daily_buckets_default_now() -> None:
    meta = StationMeta(icao="KJFK", name="JFK", country="US")
    payload = build_station_series(
        meta=meta,
        records=[_record("KJFK", datetime.now(UTC) - timedelta(minutes=1))],
        metric="metar_timeliness",
        window_key="30d",
        bucket="1d",
    )
    assert len(payload["points"]) == 30
    assert payload["points"][-1]["denominator"] == 1
    assert payload["points"][-1]["numerator"] == 1


def test_pick_dimension_returns_empty_when_metric_absent() -> None:
    assert _pick_dimension([{"id": "other"}], "metar_availability") == {}
    assert _pick_dimension([{"id": "metar_availability", "band": "A"}], "metar_availability")["band"] == "A"


def test_build_station_series_unknown_metric_raises() -> None:
    meta = StationMeta(icao="KJFK")
    with pytest.raises(ValueError, match="metric"):
        build_station_series(meta=meta, records=[], metric="nope", window_key="6h", bucket="1h", now=_NOW)


# --- stores -----------------------------------------------------------------


def _memory_store() -> StationHealthStore:
    store = StationHealthStore()
    store.record_observation(
        icao="KJFK",
        product="metar",
        tac_text="METAR KJFK 010000Z 18008KT 10SM FEW040 15/07 A3005=",
        source="ingest",
        name="John F Kennedy International",
    )
    return store


def test_memory_store_get_station_series() -> None:
    store = _memory_store()
    payload = store.get_station_series("kjfk", "metar_timeliness", "6h", "1h")
    assert payload is not None
    assert payload["icao"] == "KJFK"
    assert len(payload["points"]) == 6
    assert payload["points"][-1]["numerator"] == 1
    assert store.get_station_series("ZZZZ", "metar_timeliness", "6h", "1h") is None


def test_memory_store_load_station_is_shared_with_get_station() -> None:
    store = _memory_store()
    loaded = store._load_station("KJFK")
    assert loaded is not None
    meta, records = loaded
    assert meta.icao == "KJFK"
    assert len(records) == 1
    detail = store.get_station("KJFK")
    assert detail is not None
    assert detail["record_count"] == 1
    assert store._load_station("ZZZZ") is None


def _pg_engine(results: list[Any]) -> MagicMock:
    engine = MagicMock()
    conn = MagicMock()
    engine.connect.return_value.__enter__.return_value = conn
    conn.execute.side_effect = results
    return engine


def _pg_results(meta_row: dict[str, Any] | None, records: list[dict[str, Any]]) -> list[Any]:
    meta_result = MagicMock()
    meta_result.mappings.return_value.first.return_value = meta_row
    record_result = MagicMock()
    record_result.mappings.return_value = records
    return [meta_result, record_result]


def test_postgres_store_get_station_series_from_rows() -> None:
    now = datetime.now(UTC)
    rows = [
        {
            "icao": "KJFK",
            "product": "metar",
            "observed_at": now - timedelta(minutes=3),
            "ingested_at": now - timedelta(minutes=1),
            "tac_text": "METAR KJFK 010000Z 18008KT 10SM FEW040 15/07 A3005=",
            "source": "ingest",
            "solidus_count": 0,
            "missing_digit_count": 0,
            "lint_error_count": 0,
            "lint_warning_count": 0,
            "convert_ok": True,
        }
    ]
    store = PostgresStationHealthStore(_pg_engine(_pg_results({"icao": "KJFK", "name": "JFK", "country": "US"}, rows)))
    payload = store.get_station_series("KJFK", "tac_syntax_validity", "1d", "1h")
    assert payload is not None
    assert len(payload["points"]) == 24
    # The report is 3 minutes old: in the first minutes of an hour it sits in the bucket before the last.
    assert sum(point["numerator"] for point in payload["points"][-2:]) == 1
    assert sum(point["numerator"] for point in payload["points"]) == 1


def test_postgres_store_get_station_series_unknown_and_error() -> None:
    store = PostgresStationHealthStore(_pg_engine(_pg_results(None, [])))
    assert store.get_station_series("ZZZZ", "tac_syntax_validity", "1d", "1h") is None
    broken = MagicMock()
    broken.connect.side_effect = RuntimeError("boom")
    assert PostgresStationHealthStore(broken).get_station_series("KJFK", "tac_syntax_validity", "1d", "1h") is None
    assert PostgresStationHealthStore(broken).get_station("KJFK") is None


def test_postgres_store_get_station_uses_shared_loader() -> None:
    store = PostgresStationHealthStore(_pg_engine(_pg_results({"icao": "KJFK", "name": None, "country": None}, [])))
    detail = store.get_station("KJFK")
    assert detail is not None
    assert detail["record_count"] == 0
    assert detail["name"] is None
    assert set(detail["windows"]) == {"6h", "1d", "30d", "90d"}


# --- route ------------------------------------------------------------------


@pytest.fixture
def client() -> Iterator[TestClient]:
    set_station_health_store(_memory_store())
    with TestClient(api_module.app) as test_client:
        yield test_client
    set_station_health_store(None)


@pytest.mark.parametrize(
    ("params", "expected_window", "expected_bucket", "expected_points"),
    [
        ({"metric": "metar_availability"}, "30d", "1d", 30),
        ({"metric": "metar_timeliness", "window": "6h"}, "6h", "1h", 6),
        ({"metric": "tac_syntax_validity", "window": "1d", "bucket": "1d"}, "1d", "1d", 1),
        ({"metric": "taf_availability", "window": "90d"}, "90d", "1d", 90),
    ],
)
def test_tc_sh_020_series_route_success(
    client: TestClient,
    params: dict[str, str],
    expected_window: str,
    expected_bucket: str,
    expected_points: int,
) -> None:
    response = client.get("/api/v1/station-health/KJFK/series", params=params)
    assert response.status_code == 200
    body = response.json()
    assert body["icao"] == "KJFK"
    assert body["metric"] == params["metric"]
    assert body["window"] == expected_window
    assert body["bucket"] == expected_bucket
    assert body["computed_at"].endswith("Z")
    assert len(body["points"]) == expected_points
    point = body["points"][0]
    assert set(point) == {"t", "score_pct", "band", "numerator", "denominator"}
    assert point["t"].endswith("Z")


@pytest.mark.parametrize(
    ("path", "params", "status_code", "detail_substr"),
    [
        ("/api/v1/station-health/KJFK/series", {"metric": "bogus"}, 400, "metric"),
        ("/api/v1/station-health/KJFK/series", {"metric": "metar_availability", "window": "7d"}, 400, "window"),
        ("/api/v1/station-health/KJFK/series", {"metric": "metar_availability", "bucket": "1h"}, 400, "bucket"),
        (
            "/api/v1/station-health/KJFK/series",
            {"metric": "metar_availability", "window": "90d", "bucket": "1h"},
            400,
            "bucket",
        ),
        ("/api/v1/station-health/KJFK/series", {}, 422, ""),
        ("/api/v1/station-health/ZZZZ/series", {"metric": "metar_availability"}, 404, "Unknown"),
    ],
)
def test_tc_sh_020_series_route_failures(
    client: TestClient, path: str, params: dict[str, str], status_code: int, detail_substr: str
) -> None:
    response = client.get(path, params=params or None)
    assert response.status_code == status_code
    assert detail_substr in str(response.json()["detail"])


def test_station_detail_windows_expose_tier1_fields(client: TestClient) -> None:
    response = client.get("/api/v1/station-health/KJFK")
    assert response.status_code == 200
    block = response.json()["windows"]["6h"]
    assert block["grading_profile"] == "car-cmo-v1"
    assert isinstance(block["tier1_dimensions"], list)
    assert len(block["tier1_dimensions"]) == 9
    assert block["tier2_counts"]["report_count"] == 1


@pytest.mark.parametrize(
    ("points_raw", "expected"),
    [
        (
            ["bad", {"t": "x", "score_pct": "12.5", "band": None}],
            [{"t": "x", "score_pct": 12.5, "band": "n/a", "numerator": 0, "denominator": 0}],
        ),
        ("not-a-list", []),
    ],
)
def test_series_route_tolerates_malformed_store_payload(points_raw: Any, expected: list[dict[str, Any]]) -> None:
    class _WeirdStore:
        def get_station_series(self, icao: str, metric: str, window_key: str, bucket: str) -> dict[str, Any]:
            return {
                "icao": icao,
                "metric": metric,
                "window": window_key,
                "bucket": bucket,
                "computed_at": "t",
                "points": points_raw,
            }

    set_station_health_store(_WeirdStore())  # type: ignore[arg-type]
    try:
        with TestClient(api_module.app) as test_client:
            response = test_client.get("/api/v1/station-health/KJFK/series", params={"metric": "metar_availability"})
    finally:
        set_station_health_store(None)
    assert response.status_code == 200
    assert response.json()["points"] == expected
