"""Live feed lateness, validity parsing and ICAO country tables (FR-090). [Corpus: tests]"""

from __future__ import annotations

from dataclasses import replace
from datetime import UTC, datetime, timedelta

import pytest
from src.services.icao_country import country_for_icao, icao_region_for
from src.services.live_feed import place_label, row_id
from src.services.live_feed_timing import iso_z, lateness, parse_time, taf_validity_start
from src.services.station_health_profile import load_station_health_profile

PROFILE = replace(
    load_station_health_profile(),
    metar_timely_max_seconds=600,
    taf_timely_min_before_validity_seconds=1800,
    taf_timely_max_before_validity_seconds=3600,
)


def _t(day: int, hour: int, minute: int = 0, *, month: int = 12, year: int = 2026) -> datetime:
    return datetime(year, month, day, hour, minute, tzinfo=UTC)


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("2026-12-11T18:00:00Z", _t(11, 18)),
        ("2026-12-11T18:00:00+00:00", _t(11, 18)),
        ("2026-12-11T19:00:00+01:00", _t(11, 18)),
        ("2026-12-11T18:00:00", _t(11, 18)),
        ("", None),
        ("   ", None),
        ("nope", None),
        (None, None),
        (12, None),
    ],
)
def test_parse_time(raw: object, expected: datetime | None) -> None:
    assert parse_time(raw) == expected


def test_iso_z() -> None:
    assert iso_z(_t(11, 18)) == "2026-12-11T18:00:00Z"


@pytest.mark.parametrize(
    ("product", "received", "expected"),
    [
        ("metar", _t(11, 18, 10), (False, 10, "observation")),
        ("metar", _t(11, 18, 11), (True, 11, "observation")),
        ("speci", _t(11, 18, 31), (True, 31, "observation")),
        ("metar", _t(11, 17, 58), (False, -2, "observation")),
        ("metar", _t(11, 17, 44), (True, -16, "observation")),
        ("metar", None, (None, None, None)),
        ("sigmet", _t(11, 18, 30), (None, None, None)),
    ],
)
def test_metar_speci_lateness(
    product: str, received: datetime | None, expected: tuple[bool | None, int | None, str | None]
) -> None:
    assert lateness(product, "METAR X", _t(11, 18), received, PROFILE) == expected


def test_unknown_observation_time() -> None:
    assert lateness("metar", "METAR X", None, _t(11, 18), PROFILE) == (None, None, None)


@pytest.mark.parametrize(
    ("received", "expected"),
    [
        (_t(11, 17, 15), (False, -45, "validity")),
        (_t(11, 17, 0), (False, -60, "validity")),
        (_t(11, 17, 30), (False, -30, "validity")),
        (_t(11, 17, 40), (True, -20, "validity")),
        (_t(11, 16, 50), (True, -70, "validity")),
        (_t(11, 18, 5), (True, 5, "validity")),
    ],
)
def test_taf_lateness_window(received: datetime, expected: tuple[bool, int, str]) -> None:
    tac = "TAF TTPP 111700Z 1118/1218 09012KT TEMPO 1118/1122 5000="
    assert lateness("taf", tac, _t(11, 17), received, PROFILE) == expected


def test_default_profile_is_station_health_profile() -> None:
    profile = load_station_health_profile()
    seconds = profile.metar_timely_max_seconds
    obs = _t(11, 18)
    assert lateness("metar", "M", obs, obs + timedelta(seconds=seconds))[0] is False
    assert lateness("metar", "M", obs, obs + timedelta(seconds=seconds + 60))[0] is True


@pytest.mark.parametrize(
    ("tac", "issued", "expected"),
    [
        ("TAF X 311700Z 0100/0206=", _t(31, 17), datetime(2027, 1, 1, 0, tzinfo=UTC)),
        ("TAF X 010500Z 3118/0124=", datetime(2026, 2, 1, 5, tzinfo=UTC), datetime(2026, 1, 31, 18, tzinfo=UTC)),
        ("TAF X 111700Z 1124/1224=", _t(11, 17), _t(12, 0)),
        ("TAF X 281700Z 2818/0118=", datetime(2026, 2, 28, 17, tzinfo=UTC), datetime(2026, 2, 28, 18, tzinfo=UTC)),
        ("TAF X 302300Z 3100/0106=", datetime(2026, 4, 30, 23, tzinfo=UTC), datetime(2026, 5, 31, 0, tzinfo=UTC)),
    ],
)
def test_taf_validity_month_rollover(tac: str, issued: datetime, expected: datetime) -> None:
    assert taf_validity_start(tac, issued) == expected


@pytest.mark.parametrize(
    "tac",
    [
        "TAF X 111700Z NOVALIDITY=",
        "TAF X 111700Z 0018/1218=",
        "TAF X 111700Z 3218/0118=",
        "TAF X 111700Z 1125/1218=",
        "",
    ],
)
def test_taf_malformed_validity(tac: str) -> None:
    assert taf_validity_start(tac, _t(11, 17)) is None
    assert lateness("taf", tac, _t(11, 17), _t(11, 18), PROFILE) == (None, None, None)


def test_row_id_stable_and_distinct() -> None:
    a = row_id("TTPP", "metar", "2026-12-11T18:00:00Z", "METAR A")
    assert a == row_id("TTPP", "metar", "2026-12-11T18:00:00Z", "METAR A")
    assert a != row_id("TTPP", "metar", "2026-12-11T18:00:00Z", "METAR B")
    assert len(a) == 16


def test_place_label_variants() -> None:
    assert place_label("TTPP", lambda _c: "Piarco") == "Piarco, Trinidad and Tobago"
    assert place_label("TTPP", lambda _c: None) == "Trinidad and Tobago"
    assert place_label("QQQQ", lambda _c: "Nowhere") == "Nowhere"
    assert place_label("QQQQ", lambda _c: None) is None
    assert place_label("FIR-1", lambda _c: "x") is None


@pytest.mark.parametrize(
    ("icao", "country"),
    [
        ("TTPP", "Trinidad and Tobago"),
        (" mkjp ", "Jamaica"),
        ("CYYZ", "Canada"),
        ("YSSY", "Australia"),
        ("ZBAA", "China"),
        ("ZKPY", "North Korea"),
        ("PANC", "Alaska (USA)"),
        ("DIAP", "Côte d'Ivoire"),
        ("KJFK", "United States"),
        ("QQQQ", None),
        ("Q", None),
        ("", None),
    ],
)
def test_country_for_icao(icao: str, country: str | None) -> None:
    assert country_for_icao(icao) == country


@pytest.mark.parametrize(
    ("icao", "region"),
    [
        ("TTPP", "CAR"),
        ("MKJP", "CAR"),
        ("KJFK", "NAM"),
        ("CYYZ", "NAM"),
        ("PANC", "NAM"),
        ("PHNL", "APAC"),
        ("SBGR", "SAM"),
        ("EGLL", "EUR/NAT"),
        ("UUEE", "EUR/NAT"),
        ("FAOR", "AFI"),
        ("OMDB", "MID"),
        ("RJTT", "APAC"),
        ("QQQQ", "Other"),
        ("1ABC", "Other"),
        ("", "Other"),
    ],
)
def test_icao_region_for(icao: str, region: str) -> None:
    assert icao_region_for(icao) == region
