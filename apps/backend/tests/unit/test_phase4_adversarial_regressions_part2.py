"""Regression tests for the adversarial pass on the Beta page APIs (part 2: Station health, Live feed).

Each test name starts with the finding id it covers (M2, M5, M7, M9, L6..L12).
[Corpus: tests] [Corpus: api] [Corpus: fr FR-090..FR-097]
"""

from __future__ import annotations

import csv
import io
from datetime import UTC, datetime
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from phase4_station_health_support import build_app, clients, fresh_db, memory_store
from src.api_body_limit import BodyLimitMiddleware
from src.services import station_incident_store
from src.services.live_feed import FeedQuery, build_feed
from src.services.live_map_eval import SNAPSHOT_REPORT_CAP
from src.services.station_health_audit_render import csv_cell
from src.services.station_health_overview import resolve_period
from src.utilities.security import verify_optional_supabase_token, verify_supabase_token

_ = (clients, fresh_db, memory_store)

INC = "/api/v1/station-health/incidents"
SCH = "/api/v1/station-health/schedules"
NEW = {"icao": "TTPP", "metric_id": "taf_timeliness", "title": "No TAF", "detail": "", "corrective_action": ""}
PART = {"metar_interval_minutes": 30, "operating": "P", "operating_hours_utc": [[8, 17]], "taf_type_hours": None}


# --- M2: control characters in incidents, unsafe subjects --------------------------------------


@pytest.mark.parametrize(
    "body",
    [
        {**NEW, "title": "No\x00TAF"},
        {**NEW, "title": "a\nb"},
        {**NEW, "detail": "x\x00y"},
        {**NEW, "corrective_action": "x\x07"},
        {**NEW, "title": "\u200b\u2060"},
        {**NEW, "title": "TAF\u202e"},
    ],
)
def test_m2_incident_control_characters_are_422(clients, body: dict[str, str]) -> None:
    assert clients.as_user("u1").post(INC, json=body).status_code == 422


def test_m2_incident_multiline_detail_is_kept_and_patch_is_checked(clients) -> None:
    user = clients.as_user("u1")
    item = user.post(INC, json={**NEW, "detail": "line 1\nline 2\tend"}).json()
    assert item["detail"] == "line 1\nline 2\tend"
    assert user.patch(f"{INC}/{item['id']}", json={"detail": "x\x00"}).status_code == 422
    assert user.patch(f"{INC}/{item['id']}", json={"corrective_action": "\x1b[2J"}).status_code == 422


@pytest.mark.parametrize("sub", ["u\x00", "x" * 129, "\x7f"])
def test_m2_station_health_bad_sub_is_401(clients, sub: str) -> None:
    claims = {"sub": sub}
    clients.app.dependency_overrides[verify_supabase_token] = lambda: claims
    clients.app.dependency_overrides[verify_optional_supabase_token] = lambda: claims
    assert clients.client.post(INC, json=NEW).status_code == 401
    assert clients.client.get(INC).status_code == 401
    assert clients.client.patch(f"{SCH}/TTPP", json=PART).status_code == 401


# --- M5: body limit on station health write paths -----------------------------------------------


def test_m5_schedule_delete_with_huge_body_is_413(memory_store) -> None:
    app: FastAPI = build_app()
    app.add_middleware(BodyLimitMiddleware)
    app.dependency_overrides[verify_supabase_token] = lambda: {"sub": "u1"}
    client = TestClient(app)
    assert client.request("DELETE", f"{SCH}/TTPP", content=b"x" * (70 * 1024)).status_code == 413
    assert client.request("DELETE", f"{SCH}/TTPP").status_code == 404


# --- M7: ASCII ICAO on station health paths -----------------------------------------------------


@pytest.mark.parametrize("icao", ["k\u0131ad", "\ufb00\ufb00", "\uff34\uff34\uff30\uff30"])
def test_m7_station_health_non_ascii_icao_is_422(clients, icao: str) -> None:
    user = clients.as_user("u1")
    assert user.patch(f"{SCH}/{icao}", json=PART).status_code == 422
    assert user.post(INC, json={**NEW, "icao": icao}).status_code == 422
    assert user.get(INC, params={"icao": icao}).status_code == 422


# --- M9: incident flood limits and open-first lists ---------------------------------------------


def test_m9_twenty_open_incidents_then_409(clients) -> None:
    user = clients.as_user("u1")
    ids = [user.post(INC, json=NEW).json()["id"] for _ in range(station_incident_store.MAX_OPEN_PER_USER)]
    over = user.post(INC, json=NEW)
    assert over.status_code == 409
    assert "20 open incidents" in over.json()["detail"]
    assert clients.as_user("u2").post(INC, json=NEW).status_code == 201
    user = clients.as_user("u1")
    assert user.patch(f"{INC}/{ids[0]}", json={"status": "closed"}).status_code == 200
    assert user.post(INC, json=NEW).status_code == 201
    reopen = user.patch(f"{INC}/{ids[0]}", json={"status": "open"})
    assert reopen.status_code == 409


def test_m9_daily_limit_then_409(clients, monkeypatch) -> None:
    monkeypatch.setattr(station_incident_store, "MAX_PER_DAY", 3)
    user = clients.as_user("u1")
    for _ in range(3):
        item = user.post(INC, json=NEW).json()
        assert user.patch(f"{INC}/{item['id']}", json={"status": "closed"}).status_code == 200
    over = user.post(INC, json=NEW)
    assert over.status_code == 409
    assert "a day" in over.json()["detail"]


def test_m9_list_and_audit_show_open_incidents_before_the_cut(clients, monkeypatch) -> None:
    user = clients.as_user("u1")
    opened = user.post(INC, json={**NEW, "title": "Old but open"}).json()
    for index in range(3):
        item = user.post(INC, json={**NEW, "title": f"closed {index}"}).json()
        user.patch(f"{INC}/{item['id']}", json={"status": "closed"})
    listed = user.get(INC).json()["incidents"]
    assert listed[0]["id"] == opened["id"]
    assert [row["status"] for row in listed] == ["open", "closed", "closed", "closed"]
    first = station_incident_store.list_incidents(limit=1)
    assert [str(row.id) for row in first] == [opened["id"]]


# --- L6: schedule rules -------------------------------------------------------------------------


@pytest.mark.parametrize(
    "hours",
    [
        [[8, 17], [8, 17]],
        [[8, 17], [17, 20]],
        [[0, 23]],
        [[0, 11], [12, 23]],
        [[True, 5]],
        [["1", 5]],
        [[1.0, 5]],
    ],
)
def test_l6_bad_hour_ranges_are_422(clients, hours: list[list[Any]]) -> None:
    body = {**PART, "operating_hours_utc": hours}
    assert clients.as_user("u1").patch(f"{SCH}/TTPP", json=body).status_code == 422


@pytest.mark.parametrize(
    "changes",
    [
        {"metar_interval_minutes": True},
        {"metar_interval_minutes": "30"},
        {"metar_interval_minutes": 30.0},
        {"taf_type_hours": 24.0},
        {"taf_type_hours": "24"},
    ],
)
def test_l6_integer_fields_are_strict(clients, changes: dict[str, Any]) -> None:
    assert clients.as_user("u1").patch(f"{SCH}/TTPP", json={**PART, **changes}).status_code == 422


def test_l6_shared_schedule_last_setter_deletes(clients) -> None:
    assert clients.as_user("u1").patch(f"{SCH}/TTPP", json=PART).status_code == 200
    changed = clients.as_user("u2").patch(f"{SCH}/TTPP", json={**PART, "taf_type_hours": 24})
    assert changed.status_code == 200
    assert changed.json()["set_by_me"] is True
    assert clients.as_user("u1").delete(f"{SCH}/TTPP").status_code == 404
    assert clients.as_user("u1").get(SCH).json()["schedules"][0]["set_by_me"] is False
    assert clients.as_user("u2").delete(f"{SCH}/TTPP").status_code == 204
    good = {**PART, "operating_hours_utc": [[0, 5], [7, 23]]}
    assert clients.as_user("u1").patch(f"{SCH}/TTPP", json=good).status_code == 200


@pytest.mark.parametrize("icao", ["1TPP", "TT_P", "TTPPP", "T"])
def test_l6_schedule_icao_shape_is_422(clients, icao: str) -> None:
    assert clients.as_user("u1").patch(f"{SCH}/{icao}", json=PART).status_code == 422


# --- L7: audit CSV cells ------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("raw", "safe"),
    [
        (" =1+1", "' =1+1"),
        ("\n=1+1", "' =1+1"),
        ("\r\n@SUM(A1)", "' @SUM(A1)"),
        ("\u202e=1+1", "'=1+1"),
        ("ok\r\nline", "ok line"),
        ("a\u2066b\u2069c\u202ad", "abcd"),
        ("\tx", "'\tx"),
        ("TTPP", "TTPP"),
    ],
)
def test_l7_csv_cells_are_neutralised(raw: str, safe: str) -> None:
    assert csv_cell(raw) == safe
    out = list(csv.reader(io.StringIO(safe)))
    assert len(out) == 1


# --- L8: live feed last hour is capped ----------------------------------------------------------


def _feed_row(index: int) -> dict[str, Any]:
    return {
        "station": "TTPP",
        "product": "metar",
        "tac": f"METAR TTPP 111800Z {index:05d}KT=",
        "observed_at": "2026-12-11T18:00:00+00:00",
        "received_at": "2026-12-11T18:01:00+00:00",
        "result": "ok",
        "warning_count": 0,
        "issues": [],
    }


def test_l8_last_hour_says_when_the_snapshot_is_capped() -> None:
    now = datetime(2026, 12, 11, 18, 5, tzinfo=UTC)

    def feed(count: int) -> dict[str, Any]:
        snapshot = {"computed_at": "2026-12-11T18:04:00Z", "reports": [_feed_row(i) for i in range(count)]}
        return build_feed(snapshot, FeedQuery(), now=now, interval_seconds=900, names=lambda _icao: None)

    capped = feed(SNAPSHOT_REPORT_CAP)["last_hour"]
    assert capped["capped"] is True
    assert capped["reports"] == SNAPSHOT_REPORT_CAP
    assert feed(3)["last_hour"]["capped"] is False


# --- L11: custom overview period bounds ---------------------------------------------------------


def test_l11_custom_period_runs_from_midnight_to_midnight() -> None:
    now = datetime(2026, 12, 18, 12, tzinfo=UTC)
    oldest_day = resolve_period("30d", "2026-09-19", "2026-10-01", now=now)
    assert oldest_day.start == datetime(2026, 9, 19, tzinfo=UTC)
    assert oldest_day.end == datetime(2026, 10, 2, tzinfo=UTC)
    today = resolve_period("30d", "2026-12-18", "2026-12-18", now=now)
    assert (today.start, today.end) == (datetime(2026, 12, 18, tzinfo=UTC), now)


# --- L12: 365d is not an audit option -----------------------------------------------------------


def test_l12_audit_365d_is_422(clients) -> None:
    response = clients.client.get("/api/v1/station-health/audit-report", params={"window": "365d"})
    assert response.status_code == 422
