"""Phase 4 Station health incident log (FR-095): CRUD, close/reopen, ownership, limits.

[Corpus: tests] [Corpus: api] [Corpus: fr FR-095]

Operations covered:

- PATCH ``/api/v1/station-health/incidents/{incident_id}``
"""

from __future__ import annotations

import json
import uuid

import pytest
from phase4_station_health_support import clients, fresh_db, memory_store
from src.services import station_incident_store

_ = (clients, fresh_db, memory_store)

URL = "/api/v1/station-health/incidents"
NEW = {"icao": " ttpp ", "metric_id": "taf_timeliness", "title": "  No TAF  ", "detail": "d", "corrective_action": ""}


def test_guest_cannot_write(clients) -> None:
    guest = clients.as_user(None)
    assert guest.post(URL, json=NEW).status_code in {401, 403}
    assert guest.patch(f"{URL}/{uuid.uuid4()}", json={"status": "closed"}).status_code in {401, 403}


def test_create_list_close_reopen(clients) -> None:
    user = clients.as_user("u1")
    created = user.post(URL, json=NEW)
    assert created.status_code == 201
    item = created.json()
    assert item["icao"] == "TTPP"
    assert item["title"] == "No TAF"
    assert item["status"] == "open"
    assert item["opened_by_me"] is True
    assert item["closed_at"] is None
    second = user.post(URL, json={**NEW, "icao": "TBPB"}).json()
    listed = user.get(URL).json()["incidents"]
    assert [row["id"] for row in listed] == [second["id"], item["id"]]
    assert [row["icao"] for row in user.get(URL, params={"icao": "ttpp"}).json()["incidents"]] == ["TTPP"]
    closed = user.patch(f"{URL}/{item['id']}", json={"status": "closed", "corrective_action": "Fixed feed"}).json()
    assert closed["status"] == "closed"
    assert closed["closed_at"]
    assert closed["corrective_action"] == "Fixed feed"
    again = user.patch(f"{URL}/{item['id']}", json={"status": "closed"}).json()
    assert again["closed_at"] == closed["closed_at"]
    assert [row["id"] for row in user.get(URL, params={"status": "closed"}).json()["incidents"]] == [item["id"]]
    assert [row["id"] for row in user.get(URL, params={"status": "open"}).json()["incidents"]] == [second["id"]]
    reopened = user.patch(f"{URL}/{item['id']}", json={"status": "open", "detail": "again"}).json()
    assert reopened["status"] == "open"
    assert reopened["closed_at"] is None
    assert reopened["detail"] == "again"
    same = user.patch(f"{URL}/{item['id']}", json={"status": "open"}).json()
    assert same["status"] == "open"
    guest_view = clients.as_user(None).get(URL).json()["incidents"]
    assert all(row["opened_by_me"] is False for row in guest_view)


def test_other_user_gets_404(clients) -> None:
    item = clients.as_user("u1").post(URL, json=NEW).json()
    other = clients.as_user("u2")
    assert other.patch(f"{URL}/{item['id']}", json={"status": "closed"}).status_code == 404
    assert other.patch(f"{URL}/{uuid.uuid4()}", json={"detail": "x"}).status_code == 404
    assert other.get(URL).json()["incidents"][0]["opened_by_me"] is False


@pytest.mark.parametrize(
    "body",
    [
        {**NEW, "metric_id": "grade"},
        {**NEW, "title": "   "},
        {**NEW, "title": "x" * 161},
        {**NEW, "detail": "x" * 2001},
        {**NEW, "corrective_action": "x" * 2001},
        {**NEW, "icao": "T"},
        {**NEW, "icao": "1TPP"},
        {**NEW, "extra": True},
    ],
)
def test_create_422(clients, body) -> None:
    assert clients.as_user("u1").post(URL, json=body).status_code == 422


def test_patch_422_and_query_422(clients) -> None:
    user = clients.as_user("u1")
    item = user.post(URL, json=NEW).json()
    assert user.patch(f"{URL}/not-a-uuid", json={"status": "closed"}).status_code == 422
    assert user.patch(f"{URL}/{item['id']}", json={"status": "deleted"}).status_code == 422
    assert user.patch(f"{URL}/{item['id']}", json={"title": "x"}).status_code == 422
    assert user.get(URL, params={"status": "x"}).status_code == 422
    assert user.get(URL, params={"icao": "1234"}).status_code == 422


def test_body_limit_413(clients) -> None:
    big = json.dumps({**NEW, "detail": "x" * 17000})
    response = clients.as_user("u1").post(URL, content=big, headers={"content-type": "application/json"})
    assert response.status_code == 413


def test_store_limit_and_counts(fresh_db) -> None:
    for icao in ("TTPP", "TTPP", "TBPB"):
        station_incident_store.create_incident(
            icao=icao, metric_id="taf_timeliness", title="t", detail="", corrective_action="", user_id="u"
        )
    assert len(station_incident_store.list_incidents(limit=1)) == 1
    assert len(station_incident_store.list_incidents(limit=0)) == 1
    assert station_incident_store.open_counts_by_icao() == {"TTPP": 2, "TBPB": 1}
    assert station_incident_store.get_incident(uuid.uuid4()) is None
