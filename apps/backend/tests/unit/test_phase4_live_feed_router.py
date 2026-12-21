"""GET /api/v1/live-feed over a crafted snapshot (FR-090, D-027). [Corpus: tests] [Corpus: api]"""

from __future__ import annotations

from collections.abc import Iterator
from datetime import UTC, datetime
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from src.routers.live_feed import router
from src.services import live_feed as feed_mod
from src.services.live_map_eval_store import LiveMapEvalStore, set_live_map_eval_store
from src.services.station_health_store import set_station_health_store

NOW = datetime(2026, 12, 11, 18, 5, tzinfo=UTC)


def _row(
    station: str,
    product: str,
    tac: str,
    observed_at: str,
    received_at: str | None,
    result: str = "ok",
    warning_count: int = 0,
    issues: list[str] | None = None,
) -> dict[str, Any]:
    return {
        "station": station,
        "product": product,
        "tac": tac,
        "observed_at": observed_at,
        "received_at": received_at,
        "result": result,
        "warning_count": warning_count,
        "issues": issues or [],
    }


ROWS = [
    _row("TTPP", "metar", "METAR TTPP 111800Z 09012KT=", "2026-12-11T18:00:00+00:00", "2026-12-11T18:04:00+00:00"),
    _row(
        "TLPL",
        "metar",
        "METAR TLPL 111800Z RMK X=",
        "2026-12-11T18:00:00+00:00",
        "2026-12-11T18:03:00+00:00",
        "warn",
        1,
        ["RMK: remark kept as text"],
    ),
    _row("MZBZ", "metar", "METAR MZBZ 111740Z=", "2026-12-11T17:40:00+00:00", "2026-12-11T17:58:00+00:00"),
    _row("TLPL", "speci", "SPECI TLPL 111750Z 100018G30KT=", "2026-12-11T17:50:00Z", "2026-12-11T17:52:00Z", "err"),
    _row("TTPP", "taf", "TAF TTPP 111700Z 1118/1218 09012KT=", "2026-12-11T17:00:00Z", "2026-12-11T17:40:00Z"),
    _row("SYCJ", "metar", "METAR SYCJ 111600Z=", "2026-12-11T16:00:00Z", None, "warn", 2, ["A", "B"]),
    _row("KZNY", "sigmet", "KZNY SIGMET X=", "2026-12-11T15:00:00Z", "2026-12-11T15:01:00Z"),
    _row("FIR-1", "airmet", "AIRMET=", "not-a-time", None, "weird"),
    "not-a-mapping",
]


class _NameStore:
    """Station health stand-in: only ``search_stations``."""

    def __init__(self, names: dict[str, str], *, fail: bool = False) -> None:
        self.names = names
        self.fail = fail
        self.calls = 0

    def search_stations(self, query: str, limit: int) -> list[dict[str, Any]]:
        self.calls += 1
        if self.fail:
            raise RuntimeError("down")
        code = query.upper()
        if code == "TLPL":
            return [{"icao": "TLPX", "name": "Other", "country": None}]
        name = self.names.get(code)
        return [{"icao": code, "name": name, "country": None}] if code in self.names else []


@pytest.fixture
def snapshot_store() -> Iterator[LiveMapEvalStore]:
    store = LiveMapEvalStore()
    store.enable_memory_only()
    set_live_map_eval_store(store)
    yield store
    set_live_map_eval_store(None)


@pytest.fixture
def names() -> Iterator[_NameStore]:
    fake = _NameStore({"TTPP": "Piarco", "MZBZ": "", "SYCJ": "Cheddi Jagan"})
    set_station_health_store(fake)  # type: ignore[arg-type]
    feed_mod.clear_name_cache()
    yield fake
    set_station_health_store(None)
    feed_mod.clear_name_cache()


@pytest.fixture
def client(
    snapshot_store: LiveMapEvalStore,
    names: _NameStore,
    monkeypatch: pytest.MonkeyPatch,
) -> TestClient:
    monkeypatch.setattr(feed_mod, "_utc_now", lambda: NOW)
    monkeypatch.delenv("LIVE_MAP_EVAL_INTERVAL_SEC", raising=False)
    snapshot_store.write_snapshot({"computed_at": "2026-12-11T18:04:10Z", "reports": ROWS})
    app = FastAPI()
    app.include_router(router)
    return TestClient(app)


def test_feed_success_shape_and_order(client: TestClient) -> None:
    body = client.get("/api/v1/live-feed").json()
    assert body["computed_at"] == "2026-12-11T18:04:10Z"
    assert body["age_seconds"] == 50
    assert body["interval_seconds"] == 900
    assert body["stale"] is False
    assert body["retention_hours"] == 24
    assert body["total"] == 8
    first = body["items"][0]
    assert first["station"] == "TTPP"
    assert first["place"] == "Piarco, Trinidad and Tobago"
    assert first["product"] == "METAR"
    assert first["time"] == "2026-12-11T18:04:00Z"
    assert first["late"] is False
    assert first["delay_minutes"] == 4
    assert first["delay_basis"] == "observation"
    assert len(first["id"]) == 16
    assert first["id"] == client.get("/api/v1/live-feed").json()["items"][0]["id"]
    by_station = {(i["station"], i["product"]): i for i in body["items"]}
    assert by_station[("MZBZ", "METAR")]["late"] is True
    assert by_station[("MZBZ", "METAR")]["delay_minutes"] == 18
    assert by_station[("MZBZ", "METAR")]["place"] == "Belize"
    assert by_station[("TLPL", "METAR")]["place"] == "Saint Lucia"
    sycj = by_station[("SYCJ", "METAR")]
    assert sycj["received_at"] is None
    assert sycj["time"] == "2026-12-11T16:00:00Z"
    assert sycj["late"] is None
    assert sycj["delay_minutes"] is None
    taf = by_station[("TTPP", "TAF")]
    assert taf["delay_basis"] == "validity"
    assert taf["delay_minutes"] == -20
    # Station health rule: a TAF is timely 60 to 30 minutes before validity.
    assert taf["late"] is True
    sigmet = by_station[("KZNY", "SIGMET")]
    assert sigmet["late"] is None
    assert sigmet["place"] == "United States"
    odd = by_station[("FIR-1", "AIRMET")]
    assert odd["place"] is None
    assert odd["time"] == "not-a-time"
    assert odd["result"] == "ok"


def test_feed_counts_last_hour(client: TestClient) -> None:
    body = client.get("/api/v1/live-feed").json()
    assert body["counts"] == {"all": 8, "err": 1, "warn": 2, "late": 2}
    assert body["last_hour"] == {"reports": 5, "stations": 3, "errors": 1, "warnings": 1, "late": 2, "capped": False}


@pytest.mark.parametrize(
    ("params", "stations", "counts_all"),
    [
        ({"result": "err"}, ["TLPL"], 8),
        ({"result": "warn"}, ["TLPL", "SYCJ"], 8),
        ({"result": "late"}, ["MZBZ", "TTPP"], 8),
        ({"result": "ok"}, ["TTPP", "MZBZ", "TTPP", "KZNY", "FIR-1"], 8),
        ({"product": "taf"}, ["TTPP"], 1),
        ({"station": "tlpl"}, ["TLPL", "TLPL"], 2),
        ({"q": "  PIARCO "}, ["TTPP", "TTPP"], 2),
        ({"q": "speci"}, ["TLPL"], 1),
        ({"q": "trinidad"}, ["TTPP", "TTPP"], 2),
        ({"q": "nothing here"}, [], 0),
        ({"station": "TTPP", "product": "metar", "result": "late"}, [], 1),
    ],
)
def test_feed_filters(client: TestClient, params: dict[str, str], stations: list[str], counts_all: int) -> None:
    body = client.get("/api/v1/live-feed", params=params).json()
    assert [item["station"] for item in body["items"]] == stations
    assert body["total"] == len(stations)
    assert body["counts"]["all"] == counts_all


def test_feed_pagination(client: TestClient) -> None:
    page = client.get("/api/v1/live-feed", params={"limit": 3, "offset": 2}).json()
    full = client.get("/api/v1/live-feed").json()
    assert [i["id"] for i in page["items"]] == [i["id"] for i in full["items"][2:5]]
    assert page["total"] == 8
    tail = client.get("/api/v1/live-feed", params={"offset": 500}).json()
    assert tail["items"] == []


def test_names_are_cached_per_snapshot(client: TestClient, names: _NameStore, snapshot_store: LiveMapEvalStore) -> None:
    client.get("/api/v1/live-feed")
    calls = names.calls
    client.get("/api/v1/live-feed")
    assert names.calls == calls
    snapshot_store.write_snapshot({"computed_at": "2026-12-11T18:05:00Z", "reports": ROWS})
    client.get("/api/v1/live-feed")
    assert names.calls > calls


def test_name_lookup_error_gives_country_only(client: TestClient, names: _NameStore) -> None:
    names.fail = True
    feed_mod.clear_name_cache()
    body = client.get("/api/v1/live-feed", params={"station": "TTPP"}).json()
    assert body["items"][0]["place"] == "Trinidad and Tobago"


def test_stale_when_old(client: TestClient, snapshot_store: LiveMapEvalStore) -> None:
    snapshot_store.write_snapshot({"computed_at": "2026-12-11T17:00:00Z", "reports": []})
    body = client.get("/api/v1/live-feed").json()
    assert body["stale"] is True
    assert body["age_seconds"] == 3900
    assert body["items"] == []
    assert body["last_hour"]["reports"] == 0


def test_no_snapshot_yet(client: TestClient) -> None:
    set_live_map_eval_store(None)
    fresh = LiveMapEvalStore()
    fresh.enable_memory_only()
    set_live_map_eval_store(fresh)
    body = client.get("/api/v1/live-feed").json()
    assert body["computed_at"] is None
    assert body["age_seconds"] is None
    assert body["stale"] is True
    assert body["total"] == 0
    assert body["counts"] == {"all": 0, "err": 0, "warn": 0, "late": 0}


def test_unparsable_snapshot_time_counts_as_none(client: TestClient, snapshot_store: LiveMapEvalStore) -> None:
    snapshot_store.write_snapshot({"computed_at": None, "reports": ROWS})
    body = client.get("/api/v1/live-feed").json()
    assert body["computed_at"] is None
    assert body["items"] == []


def test_issues_not_a_list(client: TestClient, snapshot_store: LiveMapEvalStore) -> None:
    row = _row("TTPP", "metar", "METAR=", "2026-12-11T18:00:00Z", None)
    row["issues"] = "oops"
    snapshot_store.write_snapshot({"computed_at": "2026-12-11T18:04:10Z", "reports": [row]})
    assert client.get("/api/v1/live-feed").json()["items"][0]["issues"] == []


@pytest.mark.parametrize(
    "params",
    [
        {"q": "'; DROP TABLE live_map_reports"},
        {"q": "<script>alert(1)</script>"},
        {"q": "x" * 33},
        {"q": "a%b"},
        {"product": "gairmet"},
        {"result": "bad"},
        {"station": "TT"},
        {"station": "1TPP"},
        {"limit": 0},
        {"limit": 201},
        {"limit": 10**9},
        {"offset": -1},
        {"offset": 501},
        {"limit": "abc"},
    ],
)
def test_invalid_params_422(client: TestClient, params: dict[str, object]) -> None:
    assert client.get("/api/v1/live-feed", params=params).status_code == 422


def test_public_no_auth_needed(client: TestClient) -> None:
    response = client.get("/api/v1/live-feed", params={"q": "TT 01", "limit": 200, "offset": 0})
    assert response.status_code == 200


def test_utc_now_is_aware() -> None:
    assert feed_mod._utc_now().tzinfo is not None
