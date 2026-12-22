"""Phase 4 Station health overview endpoint: filters, status, sorting, periods, needs action.

[Corpus: tests] [Corpus: api] [Corpus: fr FR-090..FR-093]
"""

from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta

import pytest
from phase4_station_health_support import clients, fresh_db, make_record, memory_store, seed_store
from src.services import station_health_overview, station_health_overview_rows
from src.services.icao_country import country_for_icao
from src.services.station_health_overview import PeriodError, resolve_period
from src.services.station_health_verdict import METRIC_IDS
from src.services.station_health_verdict_config import clear_verdict_config_cache
from src.services.station_incident_store import create_incident

_ = (clients, fresh_db, memory_store)

URL = "/api/v1/station-health/overview"
GOOD = dict.fromkeys(METRIC_IDS, 99.0)
METRICS: dict[str, dict[str, float | None]] = {
    "TTPP": {**GOOD, "taf_timeliness": 0.0},
    "TBPB": dict(GOOD),
    "KJFK": {**GOOD, "tac_syntax_validity": 90.0},
    "EGLL": dict.fromkeys(METRIC_IDS),
    "SYCJ": {**GOOD, "metar_availability": 50.0, "iwxxm_xsd_pass": 80.0},
}
NAMES = {
    "TTPP": "Piarco",
    "TBPB": "Grantley Adams",
    "KJFK": "New York JFK",
    "EGLL": "London Heathrow",
    "SYCJ": "Cheddi",
}


@pytest.fixture
def seeded(clients, memory_store, monkeypatch):
    def fake_dims(*, icao, rows, window_key, window_start, window_end, schedule):
        return [{"id": key, "score_pct": value} for key, value in METRICS[icao].items()]

    monkeypatch.setattr(station_health_overview_rows, "compute_tier1_dimensions", fake_dims)
    records = [make_record(icao) for icao in METRICS]
    records += [
        make_record("TTPP", "taf"),
        make_record("SYCJ", convert_ok=False),
        make_record("SYCJ", convert_ok=False),
    ]
    records.append(make_record("KJFK", convert_ok=False))
    seed_store(memory_store, records, NAMES)
    return clients


def _icaos(payload) -> list[str]:
    return [row["icao"] for row in payload["stations"]]


def test_empty_store(clients) -> None:
    payload = clients.client.get(URL).json()
    assert payload["window"] == "30d"
    assert payload["stations"] == []
    assert payload["countries"] == []
    assert payload["summary"] == {
        "station_count": 0,
        "met_count": 0,
        "reporting_met_count": 0,
        "quality_met_count": 0,
        "error_total": 0,
        "error_station_count": 0,
        "worst_error_station": None,
    }
    assert payload["needs_action"] == {
        "below_target": [],
        "stations_without_schedule": 0,
        "open_incidents": 0,
        "schematron_not_run": True,
    }
    assert payload["cmo_criteria"] == {"label": "CMO criteria", "configured": False, "note": "To confirm"}
    assert payload["target_pct"] == 95.0
    assert payload["target_note"] == "Confirm CAR / CMO target"
    assert "grade" not in json.dumps(payload)


def test_overview_rows_sorting_summary_and_needs_action(seeded) -> None:
    create_incident(icao="TTPP", metric_id="taf_timeliness", title="t", detail="", corrective_action="", user_id="u")
    create_incident(icao="ZZZZ", metric_id="taf_timeliness", title="t", detail="", corrective_action="", user_id="u")
    payload = seeded.client.get(URL, params={"window": "1d"}).json()
    assert _icaos(payload) == ["TTPP", "SYCJ", "KJFK", "TBPB", "EGLL"]
    ttpp = payload["stations"][0]
    assert ttpp["country"] == "Trinidad and Tobago"
    assert ttpp["icao_region"] == "CAR"
    assert ttpp["lowest"] == {"metric_id": "taf_timeliness", "pct": 0.0}
    assert ttpp["metrics"]["iwxxm_schematron_pass"] is None
    assert ttpp["received"] == 2
    assert ttpp["converted_pct"] == 100.0
    egll = next(row for row in payload["stations"] if row["icao"] == "EGLL")
    assert egll["lowest"] is None
    assert egll["wmo_met"] is True
    summary = payload["summary"]
    assert summary["station_count"] == 5
    assert summary["met_count"] == 2
    assert summary["reporting_met_count"] == 3
    assert summary["quality_met_count"] == 3
    assert summary["error_total"] == 3
    assert summary["error_station_count"] == 2
    assert summary["worst_error_station"] == {"icao": "SYCJ", "errors": 2}
    below = payload["needs_action"]["below_target"]
    assert below[0] == {"icao": "TTPP", "metric_id": "taf_timeliness", "pct": 0.0}
    assert [item["pct"] for item in below] == sorted(item["pct"] for item in below)
    assert payload["needs_action"]["open_incidents"] == 1
    assert payload["needs_action"]["stations_without_schedule"] == 5
    expected = {country_for_icao(icao) for icao in METRICS} - {None}
    assert payload["countries"] == sorted(expected)
    assert "Trinidad and Tobago" in expected


@pytest.mark.parametrize(
    ("params", "expected"),
    [
        ({"icao_region": "NAM"}, ["KJFK"]),
        ({"wmo_region": "VI"}, ["EGLL"]),
        ({"country": "barbados"}, ["TBPB"]),
        ({"q": "piarco"}, ["TTPP"]),
        ({"q": "kj"}, ["KJFK"]),
        ({"q": "guyana"}, ["SYCJ"]),
        ({"status": "ok"}, ["TBPB", "EGLL"]),
        ({"status": "bad"}, ["TTPP", "SYCJ", "KJFK"]),
        ({"status": "rep"}, ["TTPP", "SYCJ"]),
        ({"status": "qual"}, ["SYCJ", "KJFK"]),
        ({"status": "conv"}, ["SYCJ", "KJFK"]),
        ({"limit": 1}, ["TTPP"]),
        ({"product": "taf"}, ["TTPP"]),
        ({"group": "cmo"}, []),
    ],
)
def test_overview_filters(seeded, params, expected) -> None:
    payload = seeded.client.get(URL, params=params).json()
    assert _icaos(payload) == expected


def test_status_filter_keeps_scope_summary(seeded) -> None:
    payload = seeded.client.get(URL, params={"status": "ok"}).json()
    assert payload["summary"]["station_count"] == 5


def test_group_cmo_uses_config(seeded, monkeypatch, tmp_path) -> None:
    path = tmp_path / "v.json"
    path.write_text(json.dumps({"cmo_members": ["TTPP"], "schematron_in_monitoring": True}), encoding="utf-8")
    monkeypatch.setenv("STATION_HEALTH_VERDICT_CONFIG_PATH", str(path))
    clear_verdict_config_cache()
    payload = seeded.client.get(URL, params={"group": "cmo"}).json()
    assert _icaos(payload) == ["TTPP"]
    assert payload["stations"][0]["cmo_member"] is True
    assert payload["stations"][0]["metrics"]["iwxxm_schematron_pass"] == 99.0
    assert payload["needs_action"]["schematron_not_run"] is False


def test_below_target_max_20(seeded, monkeypatch) -> None:
    many = {f"T{n:03d}": {**GOOD, "metar_timeliness": float(n)} for n in range(25)}
    monkeypatch.setattr(
        station_health_overview_rows,
        "compute_tier1_dimensions",
        lambda *, icao, **_: [{"id": k, "score_pct": v} for k, v in many.get(icao, GOOD).items()],
    )
    from src.services.station_health_store import get_station_health_store

    seed_store(get_station_health_store(), [make_record(icao) for icao in many])
    below = seeded.client.get(URL).json()["needs_action"]["below_target"]
    assert len(below) == 20
    assert below[0]["pct"] == 0.0
    assert below[-1]["pct"] == 19.0


def test_incident_count_failure_is_zero(seeded, monkeypatch) -> None:
    def boom():
        raise RuntimeError("db down")

    monkeypatch.setattr(station_health_overview, "open_counts_by_icao", boom)
    assert seeded.client.get(URL).json()["needs_action"]["open_incidents"] == 0


def test_record_without_registry_row_is_skipped(seeded) -> None:
    from src.services.station_health_store import get_station_health_store

    get_station_health_store()._records.append(make_record("MKJP"))
    assert "MKJP" not in _icaos(seeded.client.get(URL).json())


@pytest.mark.parametrize(
    "params",
    [
        {"window": "7d"},
        {"limit": 5001},
        {"limit": 0},
        {"q": "x" * 33},
        {"q": "<script>"},
        {"status": "x"},
        {"icao_region": "XX"},
        {"wmo_region": "VII"},
        {"group": "all"},
        {"product": "speci"},
        {"from": "2026/12/01", "to": "2026-12-02"},
        {"country": "a" * 81},
    ],
)
def test_overview_422(clients, params) -> None:
    assert clients.client.get(URL, params=params).status_code == 422


def test_custom_range_ok(clients) -> None:
    today = datetime.now(UTC).date()
    start = today - timedelta(days=10)
    payload = clients.client.get(URL, params={"from": start.isoformat(), "to": today.isoformat()}).json()
    assert payload["window"] == "custom"
    assert payload["range"]["start"] == f"{start.isoformat()}T00:00:00Z"


@pytest.mark.parametrize(
    ("date_from", "date_to", "message"),
    [
        ("2026-12-01", None, "both"),
        (None, "2026-12-01", "both"),
        ("2026-12-10", "2026-12-01", "on or before"),
        ("2025-01-01", "2026-12-18", "at most 366"),
        ("2026-01-01", "2026-01-02", "90 days"),
        ("2026-02-30", "2026-03-01", "real date"),
        ("2026-12-01", "2026-02-30", "real date"),
    ],
)
def test_custom_range_400(clients, date_from, date_to, message) -> None:
    params = {key: value for key, value in (("from", date_from), ("to", date_to)) if value}
    response = clients.client.get(URL, params=params)
    assert response.status_code == 400
    assert message in response.json()["detail"]


def test_resolve_period_future_and_clamps() -> None:
    now = datetime(2026, 12, 18, 12, tzinfo=UTC)
    with pytest.raises(PeriodError, match="future"):
        resolve_period("30d", "2026-12-19", "2026-12-20", now=now)
    period = resolve_period("30d", "2026-09-19", "2026-12-31", now=now)
    assert period.start == datetime(2026, 9, 19, tzinfo=UTC)
    assert period.end == now
    window = resolve_period("6h", None, None, now=now)
    assert (window.label, window.start) == ("6h", now - timedelta(hours=6))
