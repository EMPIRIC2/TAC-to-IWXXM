"""Phase 4 Station health: verdict rules, config loader, converter figures, PDF/CSV helpers.

[Corpus: tests] [Corpus: fr FR-090..FR-097]
"""

from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from pathlib import Path
from types import SimpleNamespace

import pytest
from phase4_station_health_support import fresh_db, make_record, memory_store, seed_store
from src.services import simple_pdf, station_health_converter, station_health_window_rows
from src.services.station_health_audit_render import csv_cell
from src.services.station_health_converter import _first_sentence, converter_figures, issue_labels, top_issue
from src.services.station_health_verdict import (
    METRIC_IDS,
    lowest_metric,
    metrics_from_dims,
    station_verdict,
)
from src.services.station_health_verdict_config import clear_verdict_config_cache, load_verdict_config

_ = (fresh_db, memory_store)

ALL_OK = dict.fromkeys(METRIC_IDS, 99.0)


@pytest.mark.parametrize(
    ("changes", "rep", "qual", "wmo"),
    [
        ({}, True, True, True),
        ({"metar_timeliness": 94.9}, False, True, False),
        ({"taf_availability": None, "taf_timeliness": None}, True, True, True),
        ({"tac_syntax_validity": 50.0}, True, False, False),
        ({"iwxxm_schematron_pass": None}, True, True, True),
        ({"metar_rule_conformance": 10.0}, True, True, True),
        ({"metar_timeliness": 95.0}, True, True, True),
    ],
)
def test_station_verdict_groups(changes, rep, qual, wmo) -> None:
    verdict = station_verdict({**ALL_OK, **changes}, 95.0)
    assert (verdict.reporting_met, verdict.quality_met, verdict.wmo_met) == (rep, qual, wmo)


def test_lowest_metric_over_nine_with_ties_and_none() -> None:
    assert lowest_metric(dict.fromkeys(METRIC_IDS)) is None
    low = lowest_metric({**ALL_OK, "taf_rule_conformance": 40.0, "metar_availability": None})
    assert (low.metric_id, low.pct) == ("taf_rule_conformance", 40.0)
    tie = lowest_metric({**ALL_OK, "metar_timeliness": 1.0, "taf_timeliness": 1.0})
    assert tie.metric_id == "metar_timeliness"
    assert station_verdict(dict.fromkeys(METRIC_IDS), 95.0).lowest is None


def test_metrics_from_dims_filters_and_schematron_flag() -> None:
    dims = [
        {"id": "metar_timeliness", "score_pct": 97.123},
        {"id": "iwxxm_schematron_pass", "score_pct": 88},
        {"id": "taf_timeliness", "score_pct": None},
        {"id": "unknown_metric", "score_pct": 5.0},
        {"id": "tac_syntax_validity", "score_pct": True},
        {"score_pct": 1.0},
    ]
    off = metrics_from_dims(dims, schematron_in_monitoring=False)
    assert off["metar_timeliness"] == 97.12
    assert off["iwxxm_schematron_pass"] is None
    assert off["taf_timeliness"] is None
    assert off["tac_syntax_validity"] is None
    assert set(off) == set(METRIC_IDS)
    on = metrics_from_dims(dims, schematron_in_monitoring=True)
    assert on["iwxxm_schematron_pass"] == 88.0


def _write(path: Path, payload: object) -> None:
    path.write_text(json.dumps(payload), encoding="utf-8")


def test_verdict_config_default_file_and_env_override(monkeypatch, tmp_path) -> None:
    monkeypatch.delenv("STATION_HEALTH_VERDICT_CONFIG_PATH", raising=False)
    clear_verdict_config_cache()
    cfg = load_verdict_config()
    assert cfg.target_pct == 95.0
    assert cfg.target_note == "Confirm CAR / CMO target"
    assert cfg.cmo_members == frozenset()
    assert (cfg.cmo_label, cfg.cmo_configured, cfg.cmo_note) == ("CMO criteria", False, "To confirm")
    assert cfg.schematron_in_monitoring is False
    path = tmp_path / "v.json"
    _write(
        path,
        {
            "target_pct": 90,
            "target_note": "  Set  ",
            "cmo_members": ["ttpp", "BAD", 12, "tbpb"],
            "cmo_criteria": {"label": "CMO", "configured": True, "note": "Agreed"},
            "schematron_in_monitoring": True,
        },
    )
    monkeypatch.setenv("STATION_HEALTH_VERDICT_CONFIG_PATH", str(path))
    clear_verdict_config_cache()
    cfg = load_verdict_config()
    assert cfg.target_pct == 90.0
    assert cfg.target_note == "Set"
    assert cfg.cmo_members == frozenset({"TTPP", "TBPB"})
    assert (cfg.cmo_label, cfg.cmo_configured, cfg.cmo_note) == ("CMO", True, "Agreed")
    assert cfg.schematron_in_monitoring is True
    clear_verdict_config_cache()


@pytest.mark.parametrize(
    "content",
    [
        None,
        "not json",
        "[1, 2]",
        json.dumps({"target_pct": 0, "cmo_members": "x", "cmo_criteria": [], "target_note": ""}),
        json.dumps({"target_pct": True, "schematron_in_monitoring": "yes"}),
        json.dumps({"target_pct": 150.0}),
        json.dumps({"target_pct": "95"}),
    ],
)
def test_verdict_config_fallbacks(monkeypatch, tmp_path, content) -> None:
    path = tmp_path / "v.json"
    if content is not None:
        path.write_text(content, encoding="utf-8")
    monkeypatch.setenv("STATION_HEALTH_VERDICT_CONFIG_PATH", str(path))
    clear_verdict_config_cache()
    cfg = load_verdict_config()
    assert cfg.target_pct == 95.0
    assert cfg.cmo_members == frozenset()
    assert cfg.cmo_configured is False
    assert cfg.schematron_in_monitoring is False
    assert cfg.target_note == "Confirm CAR / CMO target"
    clear_verdict_config_cache()


def test_converter_figures_counts() -> None:
    rows = [
        make_record("TTPP", convert_ok=True),
        make_record("TTPP", convert_ok=True, issue_codes=("WIND_FORMAT",)),
        make_record("TTPP", convert_ok=True, lint_warning_count=1),
        make_record("TTPP", convert_ok=True, lint_error_count=2),
        make_record("TTPP", convert_ok=False, issue_codes=("WIND_FORMAT", "AMD_PRESENT")),
        make_record("TTPP", convert_ok=None),
    ]
    figures = converter_figures(rows)
    assert figures.received == 6
    assert figures.converted_pct == round(100 * 4 / 6, 1)
    assert figures.errors == 1
    assert figures.warnings == 3
    assert figures.top_issue.code == "WIND_FORMAT"
    assert figures.top_issue.count == 2


def test_converter_figures_without_convert_results() -> None:
    figures = converter_figures([make_record("TTPP", convert_ok=None)])
    assert figures.converted_pct is None
    assert figures.errors == 0
    assert figures.top_issue is None
    assert converter_figures([]).received == 0


def test_top_issue_tie_and_catalog_label() -> None:
    issue_labels.cache_clear()
    rows = [make_record("TTPP", issue_codes=("ZZZ_UNKNOWN",)), make_record("TTPP", issue_codes=("AMD_PRESENT",))]
    top = top_issue(rows)
    assert top.code == "AMD_PRESENT"
    assert top.label == "This report is an amendment (AMD)"
    unknown = top_issue([make_record("TTPP", issue_codes=("ZZZ_UNKNOWN",))])
    assert unknown.label is None


def test_first_sentence_and_catalog_failures(monkeypatch, tmp_path) -> None:
    assert _first_sentence("One. Two.") == "One"
    assert _first_sentence("Only one") == "Only one"
    cases = [
        None,
        "{bad",
        json.dumps([1]),
        json.dumps({"issues": "x"}),
        json.dumps(
            {
                "issues": [
                    "x",
                    {"code": 1},
                    {"code": "a", "message_template": " "},
                    {"code": "b", "message_template": "B."},
                ]
            }
        ),
    ]
    for content in cases:
        path = tmp_path / "c.json"
        if path.exists():
            path.unlink()
        if content is not None:
            path.write_text(content, encoding="utf-8")
        monkeypatch.setattr(station_health_converter, "_CATALOG_PATH", path)
        issue_labels.cache_clear()
        labels = issue_labels()
        assert labels == ({"B": "B"} if content == cases[-1] else {})
    issue_labels.cache_clear()


def test_csv_cell_injection() -> None:
    for raw in ("=SUM(A1)", "+1", "-1", "@cmd", "\tx"):
        assert csv_cell(raw) == "'" + raw
    assert csv_cell("\rx") == "' x"
    assert csv_cell("TTPP") == "TTPP"
    assert csv_cell("") == ""


def test_simple_pdf_escape_ascii_wrap_and_pages() -> None:
    assert simple_pdf.escape_pdf_text("a (b) \\ c") == "a \\(b\\) \\\\ c"
    assert (
        simple_pdf.ascii_safe("Curaçao ≥ 95% ÷ ✓ ✕ ▼ ▲ \u2013 — · \u2018\u2019 “” … 中")
        == "Curacao >= 95% / yes no v ^ - - - '' \"\" ... ?"
    )
    wrapped = simple_pdf.wrap_lines(["", "x " * 200])
    assert wrapped[0] == ""
    assert all(len(line) <= simple_pdf.WRAP_CHARS for line in wrapped)
    one = simple_pdf.build_pdf([], title="T (1)")
    assert one.startswith(b"%PDF-1.4")
    assert one.rstrip().endswith(b"%%EOF")
    assert b"/Count 1" in one
    assert b"(T \\(1\\))" in one
    many = simple_pdf.build_pdf([f"line {i}" for i in range(simple_pdf.LINES_PER_PAGE * 2 + 1)])
    assert b"/Count 3" in many
    xref_at = int(many.rsplit(b"startxref\n", 1)[1].split(b"\n", 1)[0])
    assert many[xref_at : xref_at + 4] == b"xref"
    assert b"9 0 obj" in many
    assert b"10 0 obj" in many


def test_window_rows_memory_and_bounds(memory_store) -> None:
    seed_store(memory_store, [make_record("TTPP", minutes_ago=30), make_record("TBPB", minutes_ago=600)])
    now = datetime.now(UTC)
    stations, rows = station_health_window_rows.load_period_rows(now - timedelta(hours=2), now)
    assert {row.icao for row in rows} == {"TTPP"}
    assert set(stations) == {"TTPP", "TBPB"}
    assert station_health_window_rows.retention_start(now) == now - timedelta(days=90)


def test_window_rows_postgres_and_unknown_store(monkeypatch) -> None:
    now = datetime.now(UTC)
    inside, later = make_record("TTPP", minutes_ago=30), make_record("TTPP", minutes_ago=-30)
    calls = {}

    def fake_load(engine, *, cutoff, product_filter):
        calls["args"] = (engine, cutoff, product_filter)
        return {"TTPP": {"name": "Piarco", "country": "TT"}, "TBPB": {"name": None, "country": None}}, [inside, later]

    from src.services import station_health_postgres_load

    monkeypatch.setattr(station_health_postgres_load, "load_window_rows", fake_load)
    pg_store = SimpleNamespace(_engine="ENGINE")
    monkeypatch.setattr(station_health_window_rows, "get_station_health_store", lambda: pg_store)
    stations, rows = station_health_window_rows.load_period_rows(now - timedelta(hours=1), now)
    assert rows == [inside]
    assert stations["TTPP"].name == "Piarco"
    assert stations["TTPP"].country == "TT"
    assert stations["TBPB"].name is None
    assert stations["TBPB"].country is None
    assert calls["args"][0] == "ENGINE"
    assert calls["args"][2] is None
    monkeypatch.setattr(station_health_window_rows, "get_station_health_store", lambda: object())
    assert station_health_window_rows.load_period_rows(now - timedelta(hours=1), now) == ({}, [])
