"""Phase 4 Station health audit report export (FR-097): CSV, PDF, options, CSV injection.

[Corpus: tests] [Corpus: api] [Corpus: fr FR-090..FR-097]
"""

from __future__ import annotations

import csv
import io
import json
import re

import pytest
from phase4_station_health_support import clients, fresh_db, make_record, memory_store, seed_store
from src.services import station_health_audit, station_health_overview_rows
from src.services.station_health_audit import wdqms_category
from src.services.station_health_verdict import METRIC_IDS
from src.services.station_health_verdict_config import clear_verdict_config_cache
from src.services.station_incident_store import create_incident

_ = (clients, fresh_db, memory_store)

URL = "/api/v1/station-health/audit-report"


@pytest.fixture
def seeded(clients, memory_store, monkeypatch):
    metrics = {
        "TTPP": {**dict.fromkeys(METRIC_IDS, 99.0), "metar_availability": 50.0, "taf_timeliness": 0.0},
        "TBPB": dict.fromkeys(METRIC_IDS),
    }
    monkeypatch.setattr(
        station_health_overview_rows,
        "compute_tier1_dimensions",
        lambda *, icao, **_: [{"id": k, "score_pct": v} for k, v in metrics[icao].items()],
    )
    seed_store(
        memory_store,
        [make_record("TTPP", issue_codes=("AMD_PRESENT",)), make_record("TBPB", issue_codes=("ZZ_NOT_IN_CATALOG",))],
        {"TTPP": "=HYPERLINK(evil)", "TBPB": None},
    )
    create_incident(
        icao="TTPP", metric_id="taf_timeliness", title="-cmd", detail="d", corrective_action="", user_id="u"
    )
    closed = create_incident(icao="TTPP", metric_id="other", title="t", detail="", corrective_action="", user_id="u")
    from src.services.station_incident_store import update_incident

    update_incident(closed.id, user_id="u", changes={"status": "closed"})
    create_incident(
        icao="ZZZZ", metric_id="taf_timeliness", title="hidden", detail="", corrective_action="", user_id="u"
    )
    return clients


def _rows(text: str) -> list[list[str]]:
    return list(csv.reader(io.StringIO(text)))


def test_csv_default(seeded) -> None:
    response = seeded.client.get(URL, params={"format": "csv"})
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/csv")
    disposition = response.headers["content-disposition"]
    assert re.fullmatch(r'attachment; filename="station-health-audit-30d-\d{8}\.csv"', disposition)
    rows = _rows(response.text)
    assert rows[0] == ["Report", "Station health audit report"]
    assert ["Target", "95% [Confirm CAR / CMO target]"] in rows
    assert ["Note", "Supports QMS evidence for Annex 3 quality management."] in rows
    assert ["IWXXM Schematron", "not run in monitoring; the column is blank"] in rows
    assert not any(row and row[0] == "CMO criteria" for row in rows)
    header = rows[rows.index(["Metrics by station"]) + 1]
    assert "WDQMS METAR availability" in header
    assert len(header) == 28
    ttpp = next(row for row in rows if row and row[0] == "TTPP" and len(row) == 28)
    assert ttpp[1] == "'=HYPERLINK(evil)"
    assert ttpp[header.index("Most common issue")] == "This report is an amendment (AMD)"
    assert ttpp[header.index("WDQMS METAR availability")] == "30% to under 80%"
    tbpb = next(row for row in rows if row and row[0] == "TBPB" and len(row) == 28)
    assert tbpb[header.index("Most common issue")] == "ZZ_NOT_IN_CATALOG"
    assert tbpb[header.index("Lowest metric")] == ""
    incident_rows = [row for row in rows if len(row) == 8 and row[0] in {"TTPP", "ZZZZ"}]
    # Open incidents come first (adversarial M9), then closed ones.
    assert [row[2] for row in incident_rows] == ["'-cmd", "t"]
    assert incident_rows[1][1] == "other"
    assert incident_rows[1][5]
    assert ["Below target"] in rows
    assert ["TTPP", "TAF timeliness", "0"] in rows
    text = response.text
    assert " grade" not in text.lower()
    assert "hidden" not in text


def test_csv_cmo_and_90d(seeded) -> None:
    response = seeded.client.get(
        URL, params={"format": "csv", "window": "90d", "measures": "cmo", "include": "definitions"}
    )
    rows = _rows(response.text)
    assert "station-health-audit-90d-" in response.headers["content-disposition"]
    assert ["CMO criteria", "to confirm"] in rows
    assert seeded.client.get(URL, params={"window": "365d"}).status_code == 422
    assert ["Metrics by station"] not in rows
    assert ["Metric definitions and data sources"] in rows
    assert not any(row and row[0] == "ICAO OPMET monitoring" for row in rows)


def test_cmo_configured_and_schematron_on(seeded, monkeypatch, tmp_path) -> None:
    path = tmp_path / "v.json"
    payload = {
        "cmo_criteria": {"label": "CMO", "configured": True, "note": "Agreed list"},
        "schematron_in_monitoring": True,
    }
    path.write_text(json.dumps(payload), encoding="utf-8")
    monkeypatch.setenv("STATION_HEALTH_VERDICT_CONFIG_PATH", str(path))
    clear_verdict_config_cache()
    rows = _rows(
        seeded.client.get(URL, params={"format": "csv", "measures": "icao_opmet,cmo", "include": "metrics"}).text
    )
    assert ["CMO", "Agreed list"] in rows
    assert not any(row and row[0] == "IWXXM Schematron" for row in rows)
    header = rows[rows.index(["Metrics by station"]) + 1]
    assert "WDQMS METAR availability" not in header
    clear_verdict_config_cache()


def test_pdf(seeded) -> None:
    response = seeded.client.get(URL, params={"format": "pdf", "window": "90d"})
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert re.fullmatch(
        r'attachment; filename="station-health-audit-90d-\d{8}\.pdf"', response.headers["content-disposition"]
    )
    body = response.content
    assert body.startswith(b"%PDF-1.4")
    assert b"METRICS BY STATION" in body
    assert b"Supports QMS evidence for Annex 3 quality management." in body


def test_pdf_empty_store_sections_say_none(clients) -> None:
    body = clients.client.get(URL, params={"format": "pdf", "include": "metrics,incidents"}).content
    assert b"(None.) Tj" in body


@pytest.mark.parametrize(
    "params",
    [
        {"window": "7d"},
        {"format": "xlsx"},
        {"measures": "icao_opmet,bogus"},
        {"include": "everything"},
        {"measures": "x" * 65},
    ],
)
def test_audit_422(clients, params) -> None:
    assert clients.client.get(URL, params=params).status_code == 422


def test_incident_read_failure_gives_empty_section(seeded, monkeypatch) -> None:
    def boom(**_):
        raise RuntimeError("down")

    monkeypatch.setattr(station_health_audit, "list_incidents", boom)
    rows = _rows(seeded.client.get(URL, params={"format": "csv", "include": "incidents"}).text)
    start = rows.index(["Incidents and corrective actions"])
    assert rows[start + 2 :] == []


@pytest.mark.parametrize(
    ("pct", "text"),
    [
        (None, "not measured"),
        (120.0, "over 100%"),
        (0.0, "none received"),
        (85.0, "80% or more"),
        (40.0, "30% to under 80%"),
        (10.0, "under 30%"),
    ],
)
def test_wdqms_category(pct, text) -> None:
    assert wdqms_category(pct) == text
