"""TC-SH-019 - station-health list ``icao`` / ``q`` filters and the typeahead route."""

from __future__ import annotations

from collections.abc import Iterator
from typing import Any
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from src import api as api_module
from src.services.station_health_postgres import PostgresStationHealthStore
from src.services.station_health_search import (
    icao_matches,
    normalize_query,
    parse_icao_filter,
    query_matches,
    rank_search_matches,
    registry_filter_sql,
)
from src.services.station_health_store import StationHealthStore, set_station_health_store

_METAR = "METAR {icao} 010000Z 18008KT 10SM FEW040 15/07 A3005="


def _seed_store() -> StationHealthStore:
    store = StationHealthStore()
    for icao, name in (
        ("TTPP", "Piarco Intl"),
        ("TTCP", "Tobago"),
        ("MKJP", "Kingston Norman Manley"),
        ("MKJS", "Montego Bay Sangster"),
        ("MZBZ", "Belize Philip Goldson"),
    ):
        store.record_observation(
            icao=icao,
            product="metar",
            tac_text=_METAR.format(icao=icao),
            source="ingest",
            name=name,
        )
    return store


@pytest.fixture
def client() -> Iterator[TestClient]:
    set_station_health_store(_seed_store())
    with TestClient(api_module.app) as test_client:
        yield test_client
    set_station_health_store(None)


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        (None, None),
        ("", None),
        ("   ", None),
        ("ttpp", ("TTPP",)),
        ("TTPP, mkjp", ("TTPP", "MKJP")),
        ("MK*", ("MK*",)),
        ("mk*,TT", ("MK*", "TT")),
        ("TTPP,,MKJP,", ("TTPP", "MKJP")),
    ],
)
def test_parse_icao_filter_accepts_valid_lists(raw: str | None, expected: tuple[str, ...] | None) -> None:
    assert parse_icao_filter(raw) == expected


@pytest.mark.parametrize(
    "raw",
    ["T", "TTPPX", "TT-P", "**", "T*T", ",".join(f"A{i:03d}" for i in range(51)), "TT PP"],
)
def test_parse_icao_filter_rejects_invalid_entries(raw: str) -> None:
    with pytest.raises(ValueError, match="icao"):
        parse_icao_filter(raw)


@pytest.mark.parametrize(
    ("raw", "expected"),
    [(None, None), ("", None), (" Piarco ", "piarco"), ("mk", "mk")],
)
def test_normalize_query_trims_and_lowercases(raw: str | None, expected: str | None) -> None:
    assert normalize_query(raw) == expected


@pytest.mark.parametrize("raw", ["x" * 33, "   "])
def test_normalize_query_rejects_long_or_blank_values(raw: str) -> None:
    with pytest.raises(ValueError, match="q"):
        normalize_query(raw)


@pytest.mark.parametrize(
    ("icao", "icao_filter", "expected"),
    [
        ("TTPP", None, True),
        ("TTPP", ("TTPP",), True),
        ("TTPP", ("MKJP",), False),
        ("MKJP", ("MK*",), True),
        ("MZBZ", ("MK*",), False),
        ("TTPP", ("MK*", "TT"), False),
    ],
)
def test_icao_matches(icao: str, icao_filter: tuple[str, ...] | None, expected: bool) -> None:
    assert icao_matches(icao, icao_filter) is expected


@pytest.mark.parametrize(
    ("icao", "name", "query", "expected"),
    [
        ("TTPP", "Piarco Intl", None, True),
        ("TTPP", "Piarco Intl", "tt", True),
        ("TTPP", "Piarco Intl", "arco", True),
        ("TTPP", None, "arco", False),
        ("TTPP", "Piarco Intl", "mk", False),
    ],
)
def test_query_matches(icao: str, name: str | None, query: str | None, expected: bool) -> None:
    assert query_matches(icao, name, query) is expected


def test_rank_search_matches_orders_exact_prefix_then_name() -> None:
    rows = [
        {"icao": "TTCP", "name": "Tobago", "country": "TT"},
        {"icao": "ZZTT", "name": "Has tt in name", "country": None},
        {"icao": "TTPP", "name": "Piarco Intl", "country": "TT"},
        {"icao": "TT", "name": None, "country": None},
        {"icao": "MKJP", "name": "Kingston", "country": "JM"},
        {"icao": "AATT", "name": "Alpha tt", "country": None},
    ]
    ranked = rank_search_matches(rows, "tt", limit=10)
    assert [row["icao"] for row in ranked] == ["TT", "TTCP", "TTPP", "AATT", "ZZTT"]
    assert rank_search_matches(rows, "tt", limit=2) == ranked[:2]


@pytest.mark.parametrize(
    ("icao_filter", "query", "expect_sql", "expect_params"),
    [
        (None, None, "", {}),
        (("TTPP",), None, "UPPER(icao) = :icao_0", {"icao_0": "TTPP"}),
        (
            ("MK*", "TTPP"),
            None,
            "(UPPER(icao) LIKE :icao_0 OR UPPER(icao) = :icao_1)",
            {"icao_0": "MK%", "icao_1": "TTPP"},
        ),
        (
            None,
            "pia",
            "(UPPER(icao) LIKE :q_prefix OR LOWER(COALESCE(name, '')) LIKE :q_name)",
            {"q_prefix": "PIA%", "q_name": "%pia%"},
        ),
        (
            ("TT*",),
            "50%_x",
            "UPPER(icao) LIKE :icao_0 AND (UPPER(icao) LIKE :q_prefix OR LOWER(COALESCE(name, '')) LIKE :q_name)",
            {"icao_0": "TT%", "q_prefix": "50\\%\\_X%", "q_name": "%50\\%\\_x%"},
        ),
    ],
)
def test_registry_filter_sql(
    icao_filter: tuple[str, ...] | None,
    query: str | None,
    expect_sql: str,
    expect_params: dict[str, str],
) -> None:
    sql, params = registry_filter_sql(icao_filter, query)
    assert sql == expect_sql
    assert params == expect_params


@pytest.mark.parametrize(
    ("params", "expected_icaos"),
    [
        ({"icao": "ttpp"}, ["TTPP"]),
        ({"icao": "MK*"}, ["MKJP", "MKJS"]),
        ({"icao": "MK*,MZBZ"}, ["MKJP", "MKJS", "MZBZ"]),
        ({"q": "tt"}, ["TTCP", "TTPP"]),
        ({"q": "goldson"}, ["MZBZ"]),
        ({"q": "nothing-here"}, []),
        ({"icao": "MK*", "q": "sangster"}, ["MKJS"]),
        ({"icao": "MK*", "limit": 5000}, ["MKJP", "MKJS"]),
    ],
)
def test_tc_sh_019_list_icao_and_q_filters(
    client: TestClient, params: dict[str, object], expected_icaos: list[str]
) -> None:
    response = client.get("/api/v1/station-health", params={"window": "6h", **params})
    assert response.status_code == 200
    body = response.json()
    assert sorted(row["icao"] for row in body["stations"]) == expected_icaos
    assert body["summary"]["station_count"] == len(expected_icaos)


@pytest.mark.parametrize(
    ("params", "detail_substr"),
    [
        ({"icao": "T"}, "icao"),
        ({"icao": "TTPPP"}, "icao"),
        ({"icao": ",".join(f"A{i:03d}" for i in range(51))}, "icao"),
        ({"q": "x" * 33}, "q"),
        ({"q": "   "}, "q"),
    ],
)
def test_tc_sh_019_list_filter_validation(client: TestClient, params: dict[str, object], detail_substr: str) -> None:
    response = client.get("/api/v1/station-health", params={"window": "6h", **params})
    assert response.status_code == 400
    assert detail_substr in str(response.json()["detail"])


def test_tc_sh_019_list_limit_cap_with_icao_filter(client: TestClient) -> None:
    # Without icao / q / region the historical cap of 500 still applies.
    plain = client.get("/api/v1/station-health", params={"window": "6h", "limit": 5000})
    assert plain.status_code == 200
    assert len(plain.json()["stations"]) == 5
    filtered = client.get("/api/v1/station-health", params={"window": "6h", "q": "tt", "limit": 5000})
    assert filtered.status_code == 200
    assert len(filtered.json()["stations"]) == 2


def test_tc_sh_019_search_route_orders_and_grades(client: TestClient) -> None:
    response = client.get("/api/v1/station-health/stations", params={"q": "tt"})
    assert response.status_code == 200
    stations = response.json()["stations"]
    assert [row["icao"] for row in stations] == ["TTCP", "TTPP"]
    assert stations[0]["name"] == "Tobago"
    assert stations[0]["wmo_region"] == "IV"
    assert stations[0]["overall_grade"] in {"A", "B", "C", "D", "F"}


def test_tc_sh_019_search_route_exact_match_first_and_limit(client: TestClient) -> None:
    response = client.get("/api/v1/station-health/stations", params={"q": "mkjs", "limit": 1})
    assert response.status_code == 200
    stations = response.json()["stations"]
    assert [row["icao"] for row in stations] == ["MKJS"]
    by_name = client.get("/api/v1/station-health/stations", params={"q": "kingston"})
    assert [row["icao"] for row in by_name.json()["stations"]] == ["MKJP"]


def test_tc_sh_019_search_route_empty_query_is_400(client: TestClient) -> None:
    response = client.get("/api/v1/station-health/stations", params={"q": ""})
    assert response.status_code == 400
    assert "q" in response.json()["detail"]


def test_tc_sh_019_search_route_no_matches_skips_grade_lookup() -> None:
    class _EmptyStore:
        def search_stations(self, query: str, limit: int) -> list[dict[str, Any]]:
            return []

        def list_stations(self, **_kwargs: Any) -> dict[str, Any]:
            raise AssertionError("list_stations must not run without matches")

    set_station_health_store(_EmptyStore())  # type: ignore[arg-type]
    try:
        with TestClient(api_module.app) as test_client:
            response = test_client.get("/api/v1/station-health/stations", params={"q": "zz"})
    finally:
        set_station_health_store(None)
    assert response.status_code == 200
    assert response.json() == {"stations": []}


def test_tc_sh_019_search_route_tolerates_malformed_grade_rows() -> None:
    class _WeirdStore:
        def search_stations(self, query: str, limit: int) -> list[dict[str, Any]]:
            return [{"icao": "TTPP", "name": "Piarco", "country": "TT"}, {"icao": "TTCP", "name": None}]

        def list_stations(self, **_kwargs: Any) -> dict[str, Any]:
            return {
                "window": "6h",
                "computed_at": "t",
                "stations": ["bad", {"icao": "ttpp", "overall_grade": "B"}, {"icao": "TTCP", "overall_grade": None}],
                "summary": {},
            }

    set_station_health_store(_WeirdStore())  # type: ignore[arg-type]
    try:
        with TestClient(api_module.app) as test_client:
            response = test_client.get("/api/v1/station-health/stations", params={"q": "tt"})
    finally:
        set_station_health_store(None)
    assert response.status_code == 200
    grades = {row["icao"]: row["overall_grade"] for row in response.json()["stations"]}
    assert grades == {"TTPP": "B", "TTCP": None}


def test_tc_sh_019_search_route_null_grade_without_records() -> None:
    class _RegistryOnlyStore:
        def search_stations(self, query: str, limit: int) -> list[dict[str, Any]]:
            return [{"icao": "TTPP", "name": "Piarco", "country": "TT"}][:limit]

        def list_stations(self, **_kwargs: Any) -> dict[str, Any]:
            return {"window": "6h", "computed_at": "t", "stations": "bad", "summary": {}}

    set_station_health_store(_RegistryOnlyStore())  # type: ignore[arg-type]
    try:
        with TestClient(api_module.app) as test_client:
            response = test_client.get("/api/v1/station-health/stations", params={"q": "TTPP"})
    finally:
        set_station_health_store(None)
    assert response.status_code == 200
    assert response.json()["stations"] == [
        {"icao": "TTPP", "name": "Piarco", "wmo_region": "IV", "overall_grade": None}
    ]


@pytest.mark.parametrize(
    ("params", "status_code", "detail_substr"),
    [
        ({"q": "x" * 33}, 400, "q"),
        ({"q": "   "}, 400, "q"),
        ({}, 422, ""),
        ({"q": "tt", "limit": 51}, 422, ""),
        ({"q": "tt", "limit": 0}, 422, ""),
    ],
)
def test_tc_sh_019_search_route_validation(
    client: TestClient, params: dict[str, object], status_code: int, detail_substr: str
) -> None:
    response = client.get("/api/v1/station-health/stations", params=params or None)
    assert response.status_code == status_code
    assert detail_substr in str(response.json()["detail"])


def test_memory_store_search_stations_limit_and_shape() -> None:
    store = _seed_store()
    rows = store.search_stations("mk", limit=1)
    assert len(rows) == 1
    assert rows[0]["icao"] == "MKJP"
    assert rows[0]["name"] == "Kingston Norman Manley"
    assert "country" in rows[0]
    assert store.search_stations("zzzz", limit=5) == []


def _fake_engine(results: list[Any]) -> MagicMock:
    engine = MagicMock()
    conn = MagicMock()
    engine.connect.return_value.__enter__.return_value = conn
    conn.execute.side_effect = results
    return engine


def test_postgres_search_stations_pushes_filter_into_sql() -> None:
    result = MagicMock()
    result.mappings.return_value = [
        {"icao": "ttpp", "name": "Piarco Intl", "country": "TT"},
        {"icao": "TTCP", "name": "Tobago", "country": None},
    ]
    engine = _fake_engine([result])
    store = PostgresStationHealthStore(engine)
    rows = store.search_stations("tt", limit=5)
    assert [row["icao"] for row in rows] == ["TTCP", "TTPP"]
    conn = engine.connect.return_value.__enter__.return_value
    sql = str(conn.execute.call_args.args[0])
    params = conn.execute.call_args.args[1]
    assert "station_registry" in sql
    assert "LOWER(COALESCE(name, '')) LIKE :q_name" in sql
    assert params["q_prefix"] == "TT%"
    assert params["q_name"] == "%tt%"
    assert params["limit"] == 20  # over-fetch (4x) so ranking can promote exact / prefix hits


def test_postgres_search_stations_swallows_query_errors() -> None:
    engine = MagicMock()
    engine.connect.side_effect = RuntimeError("boom")
    store = PostgresStationHealthStore(engine)
    assert store.search_stations("tt", limit=5) == []


def test_postgres_list_stations_pushes_icao_and_q_into_registry_sql() -> None:
    station_result = MagicMock()
    station_result.mappings.return_value = [{"icao": "MKJP", "name": "Kingston", "country": "JM"}]
    record_result = MagicMock()
    record_result.mappings.return_value = []
    engine = _fake_engine([station_result, record_result])
    store = PostgresStationHealthStore(engine)
    payload = store.list_stations(window_key="6h", icao_filter=("MK*",), query="king", limit=5000)
    assert payload["stations"] == []
    conn = engine.connect.return_value.__enter__.return_value
    registry_call, records_call = conn.execute.call_args_list
    registry_sql = str(registry_call.args[0])
    assert "WHERE UPPER(icao) LIKE :icao_0 AND (UPPER(icao) LIKE :q_prefix" in registry_sql
    assert registry_call.args[1] == {"icao_0": "MK%", "q_prefix": "KING%", "q_name": "%king%"}
    records_sql = str(records_call.args[0])
    assert "icao IN (SELECT icao FROM station_registry WHERE" in records_sql
    assert records_call.args[1]["icao_0"] == "MK%"


def test_postgres_list_stations_filtered_cap_is_5000() -> None:
    station_result = MagicMock()
    station_result.mappings.return_value = []
    record_result = MagicMock()
    record_result.mappings.return_value = []
    engine = _fake_engine([station_result, record_result])
    store = PostgresStationHealthStore(engine)
    payload = store.list_stations(window_key="6h", product="metar", query="tt", limit=9999)
    assert payload["summary"]["station_count"] == 0
    conn = engine.connect.return_value.__enter__.return_value
    records_sql = str(conn.execute.call_args_list[1].args[0])
    assert "product = :product" in records_sql
