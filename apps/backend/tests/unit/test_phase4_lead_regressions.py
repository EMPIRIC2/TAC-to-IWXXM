"""Regression tests for defects the lead found while integrating phase 4.

[Corpus: tests]
"""

from __future__ import annotations

import pytest
from src.services.live_map_eval import build_snapshot_from_places
from src.services.station_health_converter import _first_sentence


def test_issue_label_drops_unfilled_format_fields() -> None:
    """Most common issue showed raw ``{token!r}`` placeholders."""
    assert _first_sentence("This report has a malformed remark group {token!r}.") == (
        "This report has a malformed remark group"
    )
    assert _first_sentence("This {product} uses {a} and {b}. More.") == "This report uses and"


def test_feed_rows_are_aerodrome_reports_only() -> None:
    """Live feed listed SIGMET place keys as stations."""
    body = build_snapshot_from_places(
        [{"place_key": "SIGMET-1", "product": "airmet", "reports": [{"observed_at": "x", "tac": "WA"}]}]
    )
    assert body["reports"] == []


class _Store:
    """Station health store stand-in with a SQLite engine."""

    def __init__(self, engine: object) -> None:
        self._engine = engine


def _registry_engine() -> object:
    from sqlalchemy import create_engine, text
    from sqlalchemy.pool import StaticPool

    engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE station_registry (icao TEXT PRIMARY KEY, name TEXT)"))
        conn.execute(text("INSERT INTO station_registry VALUES ('TTPP', 'Piarco'), ('TBPB', NULL)"))
    return engine


def test_feed_names_load_in_one_query(monkeypatch: pytest.MonkeyPatch) -> None:
    """The feed looked up each station separately (hundreds of queries per snapshot)."""
    from src.services import live_feed, station_health_store

    monkeypatch.setattr(station_health_store, "get_station_health_store", lambda: _Store(_registry_engine()))
    live_feed.clear_name_cache()
    live_feed.prime_station_names([{"station": "ttpp"}, {"station": "TBPB"}, {"station": ""}, "junk"])
    assert live_feed._names == {"TBPB": None, "TTPP": "Piarco"}
    live_feed.clear_name_cache()


@pytest.mark.parametrize("rows", [None, [], [{"station": ""}]])
def test_feed_names_skip_without_rows(monkeypatch: pytest.MonkeyPatch, rows: object) -> None:
    from src.services import live_feed, station_health_store

    monkeypatch.setattr(station_health_store, "get_station_health_store", lambda: _Store(_registry_engine()))
    live_feed.clear_name_cache()
    live_feed.prime_station_names(rows)
    assert live_feed._names == {}


def test_feed_names_memory_store_and_failure(monkeypatch: pytest.MonkeyPatch) -> None:
    from src.services import live_feed, station_health_store

    live_feed.clear_name_cache()
    monkeypatch.setattr(station_health_store, "get_station_health_store", lambda: object())
    live_feed.prime_station_names([{"station": "TTPP"}])
    assert live_feed._names == {}

    class _Broken:
        def connect(self) -> object:
            raise RuntimeError("down")

    monkeypatch.setattr(station_health_store, "get_station_health_store", lambda: _Store(_Broken()))
    live_feed.prime_station_names([{"station": "TTPP"}])
    assert live_feed._names == {}
