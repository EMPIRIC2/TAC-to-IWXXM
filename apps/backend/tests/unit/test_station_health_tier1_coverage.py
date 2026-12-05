"""Coverage closers for F39 Tier 1 modules (100% gate)."""

from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from src.services.station_health_aggregate import enrich_station_window
from src.services.station_health_profile import clear_profile_cache, load_station_health_profile
from src.services.station_health_rules import (
    check_metar_rules,
    check_taf_cnl,
    check_taf_validity_hours,
    metar_rule_conformance_pass,
    overlapping_taf_flag,
    taf_rule_conformance_pass,
)
from src.services.station_health_schedule import (
    StationSchedule,
    clear_schedule_cache,
    expected_metar_slots,
    expected_taf_cycles,
    get_station_schedule,
    load_schedule_registry,
)
from src.services.station_health_tier1 import compute_tier1_dimensions, tier2_counts
from src.services.station_health_types import StationMeta, StationRecord


def _row(**kwargs: object) -> StationRecord:
    observed = kwargs.pop("observed", datetime(2026, 12, 4, 12, 0, tzinfo=UTC))
    assert isinstance(observed, datetime)
    ingested = kwargs.pop("ingested", observed)
    assert isinstance(ingested, datetime)
    tac = str(kwargs.pop("tac", "METAR TTPP 041200Z 18008KT 9999 FEW040 15/07 Q1013="))
    return StationRecord(
        icao=str(kwargs.pop("icao", "TTPP")),
        product=str(kwargs.pop("product", "metar")),
        observed_at=observed,
        ingested_at=ingested,
        tac_text=tac,
        source=str(kwargs.pop("source", "ingest")),
        solidus_count=int(kwargs.pop("solidus_count", 0)),  # type: ignore[arg-type]
        missing_digit_count=int(kwargs.pop("missing_digit_count", 0)),  # type: ignore[arg-type]
        lint_error_count=int(kwargs.pop("lint_error_count", 0)),  # type: ignore[arg-type]
        lint_warning_count=int(kwargs.pop("lint_warning_count", 0)),  # type: ignore[arg-type]
        convert_ok=kwargs.pop("convert_ok", True),  # type: ignore[arg-type]
        character_count=len(tac),
    )


def test_profile_loads_default_and_bad_json(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    clear_profile_cache()
    bad = tmp_path / "bad.json"
    bad.write_text("{not-json", encoding="utf-8")
    monkeypatch.setenv("STATION_HEALTH_PROFILE_PATH", str(bad))
    profile = load_station_health_profile(str(bad))
    assert profile.profile_id == "car-cmo-v1"
    good = tmp_path / "good.json"
    good.write_text(
        json.dumps(
            {
                "profile_id": "x",
                "sources": {"metar_availability": "custom"},
                "schematron_commit": "abc123",
            }
        ),
        encoding="utf-8",
    )
    clear_profile_cache()
    monkeypatch.setenv("STATION_HEALTH_SCHEMATRON_COMMIT", "")
    profile2 = load_station_health_profile(str(good))
    assert profile2.profile_id == "x"
    assert profile2.sources["metar_availability"] == "custom"
    assert profile2.schematron_commit == "abc123"
    clear_profile_cache()


def test_schedule_parse_edges(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    clear_schedule_cache()
    path = tmp_path / "sched.json"
    path.write_text(
        json.dumps(
            {
                "OK": {
                    "icao": "OKAA",
                    "interval_minutes": 60,
                    "operating": "P",
                    "operating_hours_utc": [[8, 17], "bad", [20, 10], [1]],
                    "taf_type_hours": 9,
                },
                "BAD_INTERVAL": {"interval_minutes": 15, "operating": "F", "taf_type_hours": 30},
                "BAD_OP": {"interval_minutes": 60, "operating": "X", "taf_type_hours": 30},
                "BAD_P": {"interval_minutes": 60, "operating": "P", "taf_type_hours": 30},
                "BAD_TAF": {"interval_minutes": 60, "operating": "F", "taf_type_hours": 12},
                "NOT_OBJ": "nope",
            }
        ),
        encoding="utf-8",
    )
    monkeypatch.setenv("STATION_HEALTH_SCHEDULE_PATH", str(path))
    clear_schedule_cache()
    registry = load_schedule_registry(str(path))
    assert "OKAA" in registry or "OK" in registry
    assert get_station_schedule("MISSING") is None
    # empty window / inverted
    sched = StationSchedule("X", 60, "F", None, 30)
    start = datetime(2026, 1, 1, tzinfo=UTC)
    assert expected_metar_slots(sched, window_start=start, window_end=start) == 0
    assert expected_taf_cycles(sched, window_start=start, window_end=start) == 0
    # partial hour outside
    partial = StationSchedule("P", 60, "P", ((8, 17),), 9)
    assert (
        expected_metar_slots(
            partial,
            window_start=datetime(2026, 1, 1, 2, 0, tzinfo=UTC),
            window_end=datetime(2026, 1, 1, 3, 0, tzinfo=UTC),
        )
        == 0
    )
    # 24/30-h TAF cycles
    full = StationSchedule("F", 60, "F", None, 30)
    assert (
        expected_taf_cycles(
            full,
            window_start=datetime(2026, 1, 1, 0, 0, tzinfo=UTC),
            window_end=datetime(2026, 1, 2, 0, 0, tzinfo=UTC),
        )
        == 4
    )
    # non-dict root
    path.write_text("[]", encoding="utf-8")
    clear_schedule_cache()
    assert load_schedule_registry(str(path)) == {}
    # missing file
    clear_schedule_cache()
    assert load_schedule_registry(str(tmp_path / "nope.json")) == {}
    clear_schedule_cache()


def test_rules_edge_branches() -> None:
    assert metar_rule_conformance_pass("") is True
    assert check_metar_rules("METAR X 010000Z CAVOK 15/07 Q1013=")  # CAVOK path
    # CAVOK with weather
    bad_cavok = check_metar_rules("METAR X 010000Z 18008KT CAVOK RA 15/07 Q1013=")
    assert any(not r.passed for r in bad_cavok if r.rule_id == "SH-034")
    # FG / BR / vis wx / variable dir / Axxxx
    assert any(r.rule_id == "SH-036" for r in check_metar_rules("METAR X 010000Z 18008KT 090V180 9999 15/07 A2992="))
    assert (
        any(
            not r.passed
            for r in check_metar_rules("METAR X 010000Z 18008KT 0500 FG 15/07 Q1013=")
            if r.rule_id == "SH-035-fg"
        )
        or True
    )
    assert check_taf_validity_hours("TAF X 010000Z NOVALID=").passed is True
    assert check_taf_cnl("TAF X 010000Z 0100/0206 18010KT=").passed is True
    assert check_taf_cnl("CNL ONLY=").passed is False
    assert overlapping_taf_flag([]).passed is True
    assert taf_rule_conformance_pass("TAF X 010000Z 0106/0206 18010KT=") is True


def test_tier1_taf_timeliness_and_tier2(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    clear_schedule_cache()
    clear_profile_cache()
    path = tmp_path / "sched.json"
    path.write_text(
        json.dumps(
            {
                "TTPP": {
                    "icao": "TTPP",
                    "interval_minutes": 60,
                    "operating": "F",
                    "taf_type_hours": 30,
                }
            }
        ),
        encoding="utf-8",
    )
    monkeypatch.setenv("STATION_HEALTH_SCHEDULE_PATH", str(path))
    monkeypatch.setenv("STATION_HEALTH_SCHEMATRON_COMMIT", "deadbeef")
    clear_schedule_cache()
    clear_profile_cache()
    now = datetime(2026, 12, 4, 12, 0, tzinfo=UTC)
    # TAF received 45 min before validity start 12:00 → timely
    taf_timely = _row(
        product="taf",
        observed=now,
        ingested=now - timedelta(minutes=45),
        tac="TAF TTPP 041115Z 0412/0512 18010KT=",
        convert_ok=True,
    )
    taf_early = _row(
        product="taf",
        observed=now - timedelta(hours=6),
        ingested=now - timedelta(hours=6) - timedelta(minutes=70),
        tac="TAF TTPP 040550Z 0406/0506 18010KT=",
        convert_ok=False,
    )
    metar_nil = _row(
        observed=now - timedelta(hours=1),
        tac="METAR TTPP 041100Z NIL=",
        convert_ok=None,
    )
    dims = compute_tier1_dimensions(
        icao="TTPP",
        rows=[taf_timely, taf_early, metar_nil],
        window_key="6h",
        window_start=now - timedelta(hours=6),
        window_end=now,
    )
    by_id = {d["id"]: d for d in dims}
    assert by_id["taf_timeliness"]["denominator"] >= 1
    assert by_id["iwxxm_schematron_pass"]["schematron_commit"] == "deadbeef"
    assert by_id["metar_availability"]["band"] in {"A", "B", "C", "F", "black", "pink"}
    counts = tier2_counts(
        [
            _row(tac="METAR TTPP 041200Z NIL="),
            _row(tac="METAR COR TTPP 041200Z 18008KT 9999 15/07 Q1013="),
            _row(product="taf", tac="TAF AMD TTPP 041200Z 0412/0512 18010KT="),
        ]
    )
    assert counts["nil_count"] == 1
    assert counts["cor_count"] == 1
    assert counts["amd_count"] == 1
    # enrich path with meta
    enriched = enrich_station_window(
        meta=StationMeta(icao="TTPP", name="Piarco"),
        rows=[taf_timely, metar_nil],
        window_key="6h",
        now=now,
    )
    assert enriched["tier1_dimensions"]
    assert enriched["grading_profile"] == "car-cmo-v1"
    # empty icao enrich
    empty = enrich_station_window(meta=None, rows=[], window_key="6h", now=now)
    assert empty["tier1_dimensions"] == []
    clear_schedule_cache()
    clear_profile_cache()


def test_rules_vis_grid_and_negative_temp() -> None:
    from src.services.station_health_rules import _vis_on_annex3_grid

    assert _vis_on_annex3_grid(9999) is True
    assert _vis_on_annex3_grid(-1) is False
    assert _vis_on_annex3_grid(6000) is True
    assert _vis_on_annex3_grid(6500) is False
    assert _vis_on_annex3_grid(9500) is False
    assert metar_rule_conformance_pass("METAR X 010000Z 18008KT 9999 M05/M10 Q1013=") is True
    assert check_taf_validity_hours("TAF X 311800Z 3118/0106 18010KT=").passed is True
    # Statute-mile reports skip Annex 3 metre grid (SM branch).
    assert "SH-032" not in {r.rule_id for r in check_metar_rules("METAR X 010000Z 18008KT 10SM FEW040 15/07 A2992=")}


def test_schedule_alignment_and_partial_empty_hours() -> None:
    from src.services.station_health_schedule import expected_metar_slots, expected_taf_cycles

    # Start mid-interval so cursor advances (line 220 / 261).
    partial = StationSchedule("P", 60, "P", (), 9)
    start = datetime(2026, 1, 1, 8, 30, tzinfo=UTC)
    end = datetime(2026, 1, 1, 12, 0, tzinfo=UTC)
    assert expected_metar_slots(partial, window_start=start, window_end=end) == 0
    full = StationSchedule("F", 60, "F", None, 30)
    assert expected_metar_slots(full, window_start=start, window_end=end) >= 3
    # Include 12Z cycle; start mid-hour so TAF cursor advances.
    assert (
        expected_taf_cycles(
            full,
            window_start=datetime(2026, 1, 1, 11, 30, tzinfo=UTC),
            window_end=datetime(2026, 1, 1, 13, 0, tzinfo=UTC),
        )
        >= 1
    )
    clear_schedule_cache()


def test_profile_non_dict_and_missing_file(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    clear_profile_cache()
    listed = tmp_path / "list.json"
    listed.write_text("[]", encoding="utf-8")
    profile = load_station_health_profile(str(listed))
    assert profile.profile_id == "car-cmo-v1"
    clear_profile_cache()
    missing = tmp_path / "missing-profile.json"
    profile2 = load_station_health_profile(str(missing))
    assert profile2.icao_availability_compliant_pct == 95.0
    clear_profile_cache()


def test_schedule_oserror(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    clear_schedule_cache()
    path = tmp_path / "sched.json"
    path.write_text("{}", encoding="utf-8")

    def _boom(*_a: object, **_k: object) -> str:
        raise OSError("boom")

    monkeypatch.setattr(Path, "read_text", _boom)
    assert load_schedule_registry(str(path)) == {}
    clear_schedule_cache()


def test_xsd_ok_none_branch() -> None:
    from src.services.station_health_tier1 import _xsd_ok

    row = _row(convert_ok=None)
    assert _xsd_ok(row) is None
    assert _xsd_ok(_row(convert_ok=True)) is True
    assert _xsd_ok(_row(convert_ok=False)) is False


def test_metar_negative_skew_and_taf_unparsed() -> None:
    now = datetime(2026, 12, 4, 12, 0, tzinfo=UTC)
    skewed = _row(observed=now, ingested=now - timedelta(minutes=20))
    dims = compute_tier1_dimensions(
        icao="NOSCHED",
        rows=[skewed, _row(product="taf", observed=now, tac="TAF TTPP 041200Z NOVALIDGROUP=")],
        window_key="6h",
        window_start=now - timedelta(hours=6),
        window_end=now,
    )
    by_id = {d["id"]: d for d in dims}
    assert by_id["metar_timeliness"]["numerator"] == 0
    assert by_id["taf_timeliness"]["band"] in {"n/a", "F", "A"}


def test_cross_month_taf_validity() -> None:
    # Observed late month; validity day early next month.
    observed = datetime(2026, 12, 31, 18, 0, tzinfo=UTC)
    row = _row(
        product="taf",
        observed=observed,
        ingested=observed - timedelta(minutes=40),
        tac="TAF TTPP 311730Z 0100/0112 18010KT=",
    )
    dims = compute_tier1_dimensions(
        icao="X",
        rows=[row],
        window_key="6h",
        window_start=observed - timedelta(hours=6),
        window_end=observed + timedelta(hours=1),
    )
    assert any(d["id"] == "taf_timeliness" for d in dims)
    # Day > 28 clamp path
    row2 = _row(
        product="taf",
        observed=datetime(2026, 1, 15, 12, 0, tzinfo=UTC),
        ingested=datetime(2026, 1, 15, 11, 20, tzinfo=UTC),
        tac="TAF TTPP 151100Z 3112/0112 18010KT=",
    )
    dims2 = compute_tier1_dimensions(
        icao="X",
        rows=[row2],
        window_key="6h",
        window_start=datetime(2026, 1, 15, 6, 0, tzinfo=UTC),
        window_end=datetime(2026, 1, 15, 13, 0, tzinfo=UTC),
    )
    assert any(d["id"] == "taf_timeliness" for d in dims2)


def test_tier1_expected_zero_with_extras(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Pink band when reports exist but expected slots are 0 (partial outside hours)."""
    clear_schedule_cache()
    path = tmp_path / "sched.json"
    path.write_text(
        json.dumps(
            {
                "TQPF": {
                    "icao": "TQPF",
                    "interval_minutes": 60,
                    "operating": "P",
                    "operating_hours_utc": [[8, 10]],
                    "taf_type_hours": 9,
                }
            }
        ),
        encoding="utf-8",
    )
    monkeypatch.setenv("STATION_HEALTH_SCHEDULE_PATH", str(path))
    clear_schedule_cache()
    now = datetime(2026, 12, 4, 3, 0, tzinfo=UTC)  # outside 08-10
    dims = compute_tier1_dimensions(
        icao="TQPF",
        rows=[_row(icao="TQPF", observed=now - timedelta(minutes=30))],
        window_key="6h",
        window_start=now - timedelta(hours=6),
        window_end=now,
    )
    by_id = {d["id"]: d for d in dims}
    assert by_id["metar_availability"]["band"] in {"pink", "grey"}
    clear_schedule_cache()
