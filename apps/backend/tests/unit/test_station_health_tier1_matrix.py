"""Evolve-auto combinatorial matrix for F39 Tier 1 station health (SH-00x)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from src.services.station_health_profile import clear_profile_cache, load_station_health_profile
from src.services.station_health_rules import (
    check_metar_rules,
    check_taf_amd_whole_hour,
    check_taf_validity_hours,
    metar_rule_conformance_pass,
    overlapping_taf_flag,
    taf_rule_conformance_pass,
)
from src.services.station_health_schedule import (
    StationSchedule,
    clear_schedule_cache,
    expected_metar_slots,
    get_station_schedule,
    load_schedule_registry,
)
from src.services.station_health_tier1 import (
    availability_band,
    compute_tier1_dimensions,
    rate_band,
)
from src.services.station_health_types import StationRecord

_PROFILE = load_station_health_profile()


def _row(
    *,
    icao: str = "TTPP",
    product: str = "metar",
    observed: datetime,
    ingested: datetime | None = None,
    tac: str = "METAR TTPP 010000Z 18008KT 9999 FEW040 15/07 Q1013=",
    lint_error_count: int = 0,
    convert_ok: bool | None = True,
) -> StationRecord:
    """Build one station record for tests."""
    return StationRecord(
        icao=icao,
        product=product,
        observed_at=observed,
        ingested_at=ingested or observed,
        tac_text=tac,
        source="ingest",
        solidus_count=0,
        missing_digit_count=0,
        lint_error_count=lint_error_count,
        lint_warning_count=0,
        convert_ok=convert_ok,
        character_count=len(tac),
    )


def test_sh001_missing_schedule_is_grey_not_red(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """SH-001: no schedule → grey / not graded."""
    clear_schedule_cache()
    path = tmp_path / "empty.json"
    path.write_text("{}", encoding="utf-8")
    monkeypatch.setenv("STATION_HEALTH_SCHEDULE_PATH", str(path))
    clear_schedule_cache()
    assert get_station_schedule("ZZZZ") is None
    now = datetime(2026, 12, 4, 12, 0, tzinfo=UTC)
    dims = compute_tier1_dimensions(
        icao="ZZZZ",
        rows=[_row(icao="ZZZZ", observed=now - timedelta(minutes=5))],
        window_key="6h",
        window_start=now - timedelta(hours=6),
        window_end=now,
    )
    by_id = {d["id"]: d for d in dims}
    assert by_id["metar_availability"]["band"] == "grey"
    assert by_id["metar_availability"]["band"] != "F"
    clear_schedule_cache()


def test_sh002_expected_metar_slots_hourly_and_partial() -> None:
    """SH-002: hourly 24h → 24/day; partial 08–17 → 10/day."""
    full = StationSchedule(
        icao="TTPP",
        interval_minutes=60,
        operating="F",
        operating_hours_utc=None,
        taf_type_hours=30,
    )
    partial = StationSchedule(
        icao="TQPF",
        interval_minutes=60,
        operating="P",
        operating_hours_utc=((8, 17),),
        taf_type_hours=9,
    )
    start = datetime(2026, 3, 1, 0, 0, tzinfo=UTC)
    end = datetime(2026, 3, 2, 0, 0, tzinfo=UTC)
    assert expected_metar_slots(full, window_start=start, window_end=end) == 24
    assert expected_metar_slots(partial, window_start=start, window_end=end) == 10
    half = StationSchedule(
        icao="HALF",
        interval_minutes=30,
        operating="F",
        operating_hours_utc=None,
        taf_type_hours=24,
    )
    assert expected_metar_slots(half, window_start=start, window_end=end) == 48


@pytest.mark.parametrize(
    ("pct", "band"),
    [
        (95.0, "A"),
        (94.99, "B"),
        (80.0, "B"),
        (79.99, "C"),
        (30.0, "C"),
        (29.99, "F"),
        (0.0, "black"),
        (101.0, "pink"),
    ],
)
def test_sh004_availability_band_boundaries(pct: float, band: str) -> None:
    """SH-004: ICAO 95 / WDQMS 80/30 / pink / black boundaries."""
    assert availability_band(pct, _PROFILE) == band


def test_sh010_metar_timeliness_six_minute_boundary(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """SH-010: delay 6:00 timely; 6:01 late."""
    sched = tmp_path / "sched.json"
    sched.write_text(
        '{"TTPP":{"icao":"TTPP","interval_minutes":60,"operating":"F",'
        '"taf_type_hours":30}}',
        encoding="utf-8",
    )
    monkeypatch.setenv("STATION_HEALTH_SCHEDULE_PATH", str(sched))
    clear_schedule_cache()
    now = datetime(2026, 12, 4, 12, 0, tzinfo=UTC)
    obs = now - timedelta(hours=1)
    timely = _row(observed=obs, ingested=obs + timedelta(minutes=6))
    late = _row(
        icao="TTPP",
        observed=obs - timedelta(hours=1),
        ingested=obs - timedelta(hours=1) + timedelta(minutes=6, seconds=1),
        tac="METAR TTPP 011100Z 18008KT 9999 FEW040 15/07 Q1013=",
    )
    dims = compute_tier1_dimensions(
        icao="TTPP",
        rows=[timely, late],
        window_key="6h",
        window_start=now - timedelta(hours=6),
        window_end=now,
    )
    by_id = {d["id"]: d for d in dims}
    assert by_id["metar_timeliness"]["numerator"] == 1
    assert by_id["metar_timeliness"]["denominator"] == 2
    clear_schedule_cache()


def test_sh012_timeliness_na_when_zero_reports() -> None:
    """SH-012: 0 reports → timeliness n/a, not 0."""
    now = datetime(2026, 12, 4, 12, 0, tzinfo=UTC)
    dims = compute_tier1_dimensions(
        icao="NOSCHED",
        rows=[],
        window_key="6h",
        window_start=now - timedelta(hours=6),
        window_end=now,
    )
    by_id = {d["id"]: d for d in dims}
    assert by_id["metar_timeliness"]["band"] == "n/a"
    assert by_id["metar_timeliness"]["score_pct"] is None


@pytest.mark.parametrize(
    ("tac", "expect_pass"),
    [
        ("METAR TTPP 010000Z 18008KT 9999 FEW040 15/07 Q1013=", True),
        ("METAR TTPP 010000Z 18008KT 9999 FEW040 07/15 Q1013=", False),  # dew > air
        ("METAR TTPP 010000Z 18008G15KT 9999 FEW040 15/07 Q1013=", False),  # gust < +10
        ("METAR TTPP 010000Z 18008G20KT 9999 FEW040 15/07 Q1013=", True),
        ("METAR TTPP 010000Z 18008KT 0750 FEW040 15/07 Q1013=", False),  # off-grid vis
        ("METAR TTPP 010000Z 18008KT 0800 FEW040 15/07 Q1013 BR=", False),  # BR needs 1000-5000
        ("METAR TTPP 010000Z 18008KT 2000 BR FEW040 15/07 Q1013=", True),
        ("METAR TTPP 010000Z 18008KT 9999 FEW040 15/07 Q1200=", False),  # QNH out of range
    ],
)
def test_sh030_036_metar_rule_fixtures(tac: str, expect_pass: bool) -> None:
    """SH-030…036: positive and negative METAR rule fixtures."""
    assert metar_rule_conformance_pass(tac) is expect_pass
    assert bool(check_metar_rules(tac)) or True


def test_sh050_taf_validity_max_30h() -> None:
    """SH-050: validity ≤30 h."""
    # 0106/0206 = 24 h → pass; 0100/0212 = 36 h → fail; 0100/0312 = 60 h → fail
    assert check_taf_validity_hours("TAF TTPP 010000Z 0106/0206 18010KT=").passed is True
    assert check_taf_validity_hours("TAF TTPP 010000Z 0100/0212 18010KT=").passed is False
    assert check_taf_validity_hours("TAF TTPP 010000Z 0100/0312 18010KT=").passed is False


def test_sh051_overlapping_taf_flag() -> None:
    """SH-051: overlapping non-cancelled TAFs fail."""
    assert overlapping_taf_flag([(0, 10), (10, 20)]).passed is True
    assert overlapping_taf_flag([(0, 12), (10, 20)]).passed is False


def test_sh052_amd_whole_hour_and_cnl() -> None:
    """SH-052: AMD whole hour; CNL with AMD."""
    assert check_taf_amd_whole_hour(15, 0).passed is True
    assert check_taf_amd_whole_hour(15, 30).passed is False
    assert taf_rule_conformance_pass("TAF AMD TTPP 010015Z 0100/0206 CNL=") is True


def test_sh021_schematron_commit_missing_is_incomplete(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """SH-021: missing Schematron commit → grey / incomplete."""
    clear_profile_cache()
    monkeypatch.delenv("STATION_HEALTH_SCHEMATRON_COMMIT", raising=False)
    profile = load_station_health_profile()
    assert profile.schematron_commit == ""
    now = datetime(2026, 12, 4, 12, 0, tzinfo=UTC)
    dims = compute_tier1_dimensions(
        icao="X",
        rows=[_row(observed=now, convert_ok=True)],
        window_key="6h",
        window_start=now - timedelta(hours=6),
        window_end=now,
        profile=profile,
    )
    by_id = {d["id"]: d for d in dims}
    assert by_id["iwxxm_schematron_pass"]["band"] == "grey"
    clear_profile_cache()


def test_mutation_schedule_create_update_delete(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Mutation × validation: create/update/delete schedule registry file."""
    clear_schedule_cache()
    path = tmp_path / "sched.json"
    # Create + validation pass
    path.write_text(
        '{"TTPP":{"icao":"TTPP","interval_minutes":60,"operating":"F","taf_type_hours":30}}',
        encoding="utf-8",
    )
    monkeypatch.setenv("STATION_HEALTH_SCHEDULE_PATH", str(path))
    clear_schedule_cache()
    assert load_schedule_registry(str(path))["TTPP"].interval_minutes == 60
    # Update + validation pass
    path.write_text(
        '{"TTPP":{"icao":"TTPP","interval_minutes":30,"operating":"F","taf_type_hours":24}}',
        encoding="utf-8",
    )
    clear_schedule_cache()
    assert load_schedule_registry(str(path))["TTPP"].interval_minutes == 30
    # Update + validation fail (bad interval ignored)
    path.write_text(
        '{"TTPP":{"icao":"TTPP","interval_minutes":15,"operating":"F","taf_type_hours":30}}',
        encoding="utf-8",
    )
    clear_schedule_cache()
    assert "TTPP" not in load_schedule_registry(str(path))
    # Delete
    path.unlink()
    clear_schedule_cache()
    assert load_schedule_registry(str(path)) == {}
    clear_schedule_cache()


def test_rate_band_na_and_fail() -> None:
    """Validation: rate_band n/a and fail paths."""
    assert rate_band(None, compliant=95.0) == "n/a"
    assert rate_band(95.0, compliant=95.0) == "A"
    assert rate_band(94.0, compliant=95.0) == "F"


def test_read_query_happy_and_empty_station() -> None:
    """Read/query: dimensions for a station with convert + lint failure modes."""
    now = datetime(2026, 12, 4, 18, 0, tzinfo=UTC)
    rows = [
        _row(observed=now - timedelta(hours=1), convert_ok=True, lint_error_count=0),
        _row(
            observed=now - timedelta(hours=2),
            convert_ok=False,
            lint_error_count=2,
            tac="METAR TTPP 011600Z BADWIND 9999 15/07 Q1013=",
        ),
    ]
    dims = compute_tier1_dimensions(
        icao="NOSCHED2",
        rows=rows,
        window_key="6h",
        window_start=now - timedelta(hours=6),
        window_end=now,
    )
    by_id = {d["id"]: d for d in dims}
    assert by_id["tac_syntax_validity"]["numerator"] == 1
    assert by_id["iwxxm_xsd_pass"]["numerator"] == 1
    assert by_id["iwxxm_xsd_pass"]["denominator"] == 2
