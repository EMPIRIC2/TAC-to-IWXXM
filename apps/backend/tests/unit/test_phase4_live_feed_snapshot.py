"""Snapshot ``reports`` rows and cache ``received_at`` (FR-090, D-027). [Corpus: tests]"""

from __future__ import annotations

from dataclasses import replace
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from src.services import live_map_eval as eval_mod
from src.services.live_map_cache import LiveMapCache, LiveMapReport, engine_for_url, report_times
from src.services.live_map_eval import build_snapshot_from_places
from src.services.live_map_eval_store import empty_snapshot

WORLD: dict[str, Any] = {"west": -180.0, "south": -90.0, "east": 180.0, "north": 90.0, "products": {"metar"}}


def _place(place_key: str, product: str, reports: object) -> dict[str, Any]:
    return {"place_key": place_key, "product": product, "reports": reports}


def _rep(
    observed: str, received: object = None, *, iwxxm: str | None = "<x/>", issues: object = None
) -> dict[str, Any]:
    return {
        "observed_at": observed,
        "tac": f"METAR {observed}",
        "iwxxm": iwxxm,
        "issues": [] if issues is None else issues,
        "received_at": received,
    }


def test_snapshot_reports_results_and_order() -> None:
    places = [
        _place(
            "TTPP",
            "metar",
            [
                _rep("2026-12-11T18:00:00Z", "2026-12-11T18:04:00+00:00"),
                _rep("2026-12-11T17:00:00Z", None, issues=["W1: a", "", "W2: b", "W3", "W4", "W5", "W6"]),
                _rep("2026-12-11T16:00:00Z", "2026-12-11T16:20:00Z", iwxxm=None, issues=["E: bad"]),
            ],
        ),
        _place(
            "TLPL",
            "speci",
            [
                _rep("2026-12-11T17:50:00Z", "2026-12-11T17:52:00Z", iwxxm="<translationFailedTAC/>"),
                _rep("bad-time", ""),
                _rep("2026-12-11T15:00:00Z", None, iwxxm=None),
            ],
        ),
        _place("X", "metar", "nope"),
    ]
    body = build_snapshot_from_places(places, computed_at=datetime(2026, 12, 11, 18, 5, tzinfo=UTC))
    rows = body["reports"]
    assert [(r["station"], r["observed_at"]) for r in rows] == [
        ("TTPP", "2026-12-11T18:00:00Z"),
        ("TLPL", "2026-12-11T17:50:00Z"),
        ("TTPP", "2026-12-11T17:00:00Z"),
        ("TTPP", "2026-12-11T16:00:00Z"),
        ("TLPL", "2026-12-11T15:00:00Z"),
        ("TLPL", "bad-time"),
    ]
    by_obs = {r["observed_at"]: r for r in rows}
    assert by_obs["2026-12-11T18:00:00Z"]["result"] == "ok"
    assert by_obs["2026-12-11T18:00:00Z"]["received_at"] == "2026-12-11T18:04:00+00:00"
    warn = by_obs["2026-12-11T17:00:00Z"]
    assert warn["result"] == "warn"
    assert warn["warning_count"] == 6
    assert warn["issues"] == ["W1: a", "W2: b", "W3", "W4", "W5"]
    assert warn["received_at"] is None
    assert by_obs["2026-12-11T16:00:00Z"]["result"] == "err"
    assert by_obs["2026-12-11T16:00:00Z"]["warning_count"] == 0
    assert by_obs["2026-12-11T17:50:00Z"]["result"] == "err"
    assert by_obs["2026-12-11T15:00:00Z"]["result"] == "ok"
    assert by_obs["bad-time"]["received_at"] is None
    # FR-045 aggregate keys stay as before; only ``reports`` is new.
    assert set(body) == set(empty_snapshot()) | {"reports"}
    assert body["convert_failure_count"] == 2


def test_snapshot_report_cap(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(eval_mod, "SNAPSHOT_REPORT_CAP", 2)
    reports = [_rep(f"2026-12-11T1{i}:00:00Z") for i in range(5)]
    body = build_snapshot_from_places([_place("TTPP", "metar", reports)])
    assert [r["observed_at"] for r in body["reports"]] == ["2026-12-11T14:00:00Z", "2026-12-11T13:00:00Z"]


def test_parse_time_branches() -> None:
    assert eval_mod._parse_time("2026-12-11T18:00:00") == datetime(2026, 12, 11, 18, tzinfo=UTC)
    assert eval_mod._parse_time(" ") is None
    assert eval_mod._parse_time(None) is None
    assert eval_mod._parse_time("x") is None


def _report(minutes: int, tac: str = "METAR KJFK=") -> LiveMapReport:
    return LiveMapReport(
        place_key="KJFK",
        product="metar",
        observed_at=datetime.now(UTC).replace(microsecond=0) - timedelta(minutes=minutes),
        tac=tac,
        latitude=40.6,
        longitude=-73.8,
    )


def test_cache_sets_received_at_and_keeps_first(monkeypatch: pytest.MonkeyPatch) -> None:
    cache = LiveMapCache(engine_for_url(None))
    report = _report(10)
    first = datetime.now(UTC).replace(microsecond=0)
    monkeypatch.setattr(report_times, "_utc_now", lambda: first)
    cache.store(report)
    stored = cache.query(**WORLD)[0]["reports"][0]
    assert stored["received_at"] == first.isoformat()
    later = first + timedelta(minutes=30)
    monkeypatch.setattr(report_times, "_utc_now", lambda: later)
    cache.store(report)
    cache.store(replace(report, tac="METAR KJFK CORRECTED="))
    again = cache.query(**WORLD)[0]["reports"][0]
    assert again["received_at"] == first.isoformat()
    assert again["tac"] == "METAR KJFK CORRECTED="
    cache.store(_report(5))
    newest = cache.query(**WORLD)[0]["reports"][0]
    assert newest["received_at"] == later.isoformat()


def test_received_text_branches() -> None:
    assert report_times.received_text(None) is None
    assert report_times.received_text("2026-12-11") is None
    assert report_times.received_text(datetime(2026, 12, 11, 18, 4)) == "2026-12-11T18:04:00+00:00"
    assert report_times.received_text(datetime(2026, 12, 11, 19, 4, tzinfo=UTC)) == "2026-12-11T19:04:00+00:00"


def test_received_now_uses_clock(monkeypatch: pytest.MonkeyPatch) -> None:
    stamp = datetime(2026, 12, 11, 18, 4, tzinfo=UTC)
    monkeypatch.setattr(report_times, "_utc_now", lambda: stamp)
    assert report_times.received_now() == stamp


def test_snapshot_feed_rows_skip_area_products() -> None:
    """SIGMET places still count in the aggregates but are not Live feed rows."""
    body = build_snapshot_from_places(
        [
            _place("SIGMET-ABC", "sigmet", [{"observed_at": "2026-12-11T18:00:00Z", "tac": "WSXX", "iwxxm": "<x/>"}]),
            _place("TTPP", "metar", [{"observed_at": "2026-12-11T18:00:00Z", "tac": "METAR TTPP", "iwxxm": "<x/>"}]),
        ]
    )
    assert [row["station"] for row in body["reports"]] == ["TTPP"]
    assert body["iwxxm_validation"]["pass"] == 2
