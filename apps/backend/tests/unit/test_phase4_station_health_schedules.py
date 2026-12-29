"""Phase 4 Station health schedules (FR-094): CRUD, auth, ownership, limits, lookup order.

[Corpus: tests] [Corpus: api] [Corpus: fr FR-094]

Operations covered:

- GET ``/api/v1/station-health/schedules``
- DELETE, PATCH ``/api/v1/station-health/schedules/{icao}``
"""

from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from typing import ClassVar

import pytest
from phase4_station_health_support import clients, fresh_db, make_record, memory_store, seed_store
from src.services import station_health_db, station_schedule_store
from src.services.station_health_schedule import (
    StationSchedule,
    clear_schedule_cache,
    expected_taf_cycles,
    get_station_schedule,
)

_ = (clients, fresh_db, memory_store)

URL = "/api/v1/station-health/schedules"
FULL = {"metar_interval_minutes": 60, "operating": "F", "taf_type_hours": 24}
PART = {
    "metar_interval_minutes": 30,
    "operating": "P",
    "operating_hours_utc": [[8, 17], [20, 22]],
    "taf_type_hours": None,
}


def _listed(client, icao: str) -> dict:
    return next(item for item in client.get(URL).json()["schedules"] if item["icao"] == icao)


def _registry(monkeypatch, tmp_path, payload) -> None:
    path = tmp_path / "schedules.json"
    path.write_text(json.dumps(payload), encoding="utf-8")
    monkeypatch.setenv("STATION_HEALTH_SCHEDULE_PATH", str(path))
    clear_schedule_cache()


def test_guest_cannot_write(clients) -> None:
    guest = clients.as_user(None)
    assert guest.patch(f"{URL}/TTPP", json=FULL).status_code in {401, 403}
    assert guest.delete(f"{URL}/TTPP").status_code in {401, 403}


def test_crud_round_trip(clients) -> None:
    user = clients.as_user("u1")
    created = user.patch(f"{URL}/ttpp", json=FULL)
    assert created.status_code == 200
    body = created.json()
    assert body["icao"] == "TTPP"
    assert body["source"] == "operator"
    assert body["set_by_me"] is True
    assert body["updated_at"].endswith("Z")
    assert _listed(user, "TTPP")["taf_type_hours"] == 24
    replaced = user.patch(f"{URL}/TTPP", json=PART).json()
    assert replaced["operating_hours_utc"] == [[8, 17], [20, 22]]
    assert replaced["taf_type_hours"] is None
    assert [item["icao"] for item in user.get(URL).json()["schedules"]] == ["TTPP"]
    guest = clients.as_user(None)
    assert _listed(guest, "TTPP")["set_by_me"] is False
    user = clients.as_user("u1")
    assert user.delete(f"{URL}/TTPP").status_code == 204
    assert user.get(URL).json()["schedules"] == []


def test_other_user_cannot_delete_but_can_update(clients) -> None:
    clients.as_user("u1").patch(f"{URL}/TTPP", json=FULL)
    other = clients.as_user("u2")
    assert other.delete(f"{URL}/TTPP").status_code == 404
    assert _listed(other, "TTPP")["set_by_me"] is False
    assert other.patch(f"{URL}/TTPP", json=PART).json()["set_by_me"] is True
    assert clients.as_user("u1").delete(f"{URL}/TTPP").status_code == 404
    assert clients.as_user("u2").delete(f"{URL}/TTPP").status_code == 204


@pytest.mark.parametrize(
    "body",
    [
        {**FULL, "metar_interval_minutes": 15},
        {**FULL, "operating": "X"},
        {**FULL, "operating_hours_utc": [[0, 23]]},
        {"metar_interval_minutes": 60, "operating": "P"},
        {"metar_interval_minutes": 60, "operating": "P", "operating_hours_utc": []},
        {"metar_interval_minutes": 60, "operating": "P", "operating_hours_utc": [[5, 3]]},
        {"metar_interval_minutes": 60, "operating": "P", "operating_hours_utc": [[0, 24]]},
        {"metar_interval_minutes": 60, "operating": "P", "operating_hours_utc": [[-1, 3]]},
        {"metar_interval_minutes": 60, "operating": "P", "operating_hours_utc": [[1, 2]] * 5},
        {**FULL, "taf_type_hours": 12},
        {**FULL, "extra": 1},
    ],
)
def test_patch_422(clients, body) -> None:
    assert clients.as_user("u1").patch(f"{URL}/TTPP", json=body).status_code == 422


@pytest.mark.parametrize("icao", ["TT", "1TPP", "TTPPX", "TT-P"])
def test_bad_icao_422(clients, icao) -> None:
    user = clients.as_user("u1")
    assert user.patch(f"{URL}/{icao}", json=FULL).status_code == 422
    assert user.delete(f"{URL}/{icao}").status_code == 422


def test_body_limit_413(clients) -> None:
    user = clients.as_user("u1")
    big = json.dumps({**FULL, "pad": "x" * 5000})
    assert user.patch(f"{URL}/TTPP", content=big, headers={"content-type": "application/json"}).status_code == 413
    response = user.patch(
        f"{URL}/TTPP",
        content=big,
        headers={"content-type": "application/json", "content-length": "10"},
    )
    assert response.status_code in {413, 422}


def test_body_limit_checks_real_body() -> None:
    import asyncio

    from fastapi import HTTPException
    from src.routers.station_health_route_utils import body_limit

    class FakeRequest:
        headers: ClassVar[dict[str, str]] = {"content-length": "abc"}

        async def body(self) -> bytes:
            return b"x" * 10

    with pytest.raises(HTTPException) as err:
        asyncio.run(body_limit(5)(FakeRequest()))
    assert err.value.status_code == 413
    asyncio.run(body_limit(50)(FakeRequest()))


def test_token_without_sub_is_401(clients) -> None:
    clients.as_user("u1")
    from src.utilities.security import verify_supabase_token

    clients.app.dependency_overrides[verify_supabase_token] = lambda: {}
    assert clients.client.patch(f"{URL}/TTPP", json=FULL).status_code == 401


def test_registry_fallback_and_db_first(clients, monkeypatch, tmp_path) -> None:
    _registry(
        monkeypatch,
        tmp_path,
        {
            "TBPB": {"interval_minutes": 30, "operating": "P", "operating_hours_utc": [[6, 18]], "taf_type_hours": 9},
            "TTPP": {"interval_minutes": 60, "operating": "F", "taf_type_hours": 30},
        },
    )
    guest = clients.as_user(None)
    reg = _listed(guest, "TBPB")
    assert reg["source"] == "registry"
    assert reg["operating_hours_utc"] == [[6, 18]]
    assert reg["updated_at"] is None
    assert _listed(guest, "TTPP")["operating_hours_utc"] is None
    assert get_station_schedule("ttpp").taf_type_hours == 30
    clients.as_user("u1").patch(f"{URL}/TTPP", json=PART)
    assert get_station_schedule("TTPP").interval_minutes == 30
    listed = {item["icao"]: item["source"] for item in clients.as_user(None).get(URL).json()["schedules"]}
    assert listed == {"TBPB": "registry", "TTPP": "operator"}


def test_overview_has_schedule_and_availability(clients, memory_store) -> None:
    seed_store(memory_store, [make_record("TTPP", minutes_ago=m) for m in (10, 70, 130)])
    before = clients.client.get("/api/v1/station-health/overview", params={"window": "6h"}).json()
    assert before["stations"][0]["has_schedule"] is False
    assert before["stations"][0]["metrics"]["metar_availability"] is None
    clients.as_user("u1").patch(f"{URL}/TTPP", json=FULL)
    after = clients.as_user(None).get("/api/v1/station-health/overview", params={"window": "6h"}).json()
    assert after["stations"][0]["has_schedule"] is True
    assert after["stations"][0]["metrics"]["metar_availability"] is not None
    assert after["needs_action"]["stations_without_schedule"] == 0


def test_snapshot_cache_and_failure(fresh_db, monkeypatch) -> None:
    station_schedule_store.upsert_schedule(
        icao="TTPP", metar_interval_minutes=60, operating="F", operating_hours_utc=None, taf_type_hours=24, user_id="u"
    )
    first = station_schedule_store.schedule_snapshot()
    assert station_schedule_store.schedule_snapshot() is first
    station_schedule_store.clear_schedule_snapshot()

    def boom():
        raise RuntimeError("down")

    monkeypatch.setattr(station_schedule_store, "list_schedules", boom)
    assert station_schedule_store.schedule_snapshot() == {}


def test_no_taf_schedule_expects_no_taf() -> None:
    sched = StationSchedule("TTPP", 60, "F", None, None)
    now = datetime(2026, 12, 18, tzinfo=UTC)
    assert expected_taf_cycles(sched, window_start=now, window_end=now + timedelta(days=1)) == 0
    sched24 = StationSchedule("TTPP", 60, "F", None, 24)
    assert expected_taf_cycles(sched24, window_start=now, window_end=now + timedelta(days=1)) == 4


def test_engine_url_switch_and_as_utc(fresh_db, monkeypatch) -> None:
    first = station_health_db.get_engine()
    assert station_health_db.get_engine() is first
    monkeypatch.setenv("DATABASE_URL", "postgresql://u:p@127.0.0.1:1/none")
    second = station_health_db.get_engine()
    assert second is not first
    assert second.dialect.name == "postgresql"
    monkeypatch.delenv("DATABASE_URL")
    assert station_health_db.get_engine().dialect.name == "sqlite"
    naive = datetime(2026, 1, 1)
    assert station_health_db.as_utc(naive).tzinfo is UTC
    aware = datetime(2026, 1, 1, tzinfo=UTC)
    assert station_health_db.as_utc(aware) == aware
    assert station_health_db.as_utc(None) is None
    assert station_health_db.utc_now().tzinfo is UTC
