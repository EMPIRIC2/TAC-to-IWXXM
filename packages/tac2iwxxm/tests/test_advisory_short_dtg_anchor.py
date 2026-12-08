"""Advisory ``DD/HHMMZ`` DTG resolves from the bulletin anchor or conversion time.

TCA / VAA / SWXA / VONA ``DTG`` normally carries ``YYYYMMDD``. A stamp without
the year used to fail conversion ("unable to parse TCA DTG"). It now resolves
like METAR / TAF day stamps: ``bulletin_date`` anchor first, else the current
UTC date. Explicit years stay as written (WMO A2-2 remains 2004).
[Corpus: product §F26/F27/F28/F32] [Corpus: domain]
"""

from __future__ import annotations

from datetime import UTC, date, datetime

import pytest
from tac2iwxxm.slot_builders.swxa import parse_swxa
from tac2iwxxm.slot_builders.vaa_tca import parse_tca, parse_vaa
from tac2iwxxm.slot_builders.vona import parse_vona
from tac2iwxxm.time_anchor import (
    ImpossibleTacDay,
    pop_bulletin_anchor,
    push_bulletin_anchor,
    short_dtg_to_iso,
)

from tac2iwxxm import time_anchor


@pytest.fixture
def anchored():
    token = push_bulletin_anchor("2026-12-07")
    try:
        yield "2026-12-07"
    finally:
        pop_bulletin_anchor(token)


@pytest.fixture
def fixed_today(monkeypatch: pytest.MonkeyPatch):
    class _FixedDatetime(datetime):
        @classmethod
        def now(cls, tz=None):
            return datetime(2026, 12, 7, 15, 30, tzinfo=UTC if tz is None else tz)

    monkeypatch.setattr(time_anchor, "datetime", _FixedDatetime)
    return date(2026, 12, 7)


class TestShortDtgHelper:
    def test_anchor_full_date_wraps_to_previous_month(self, anchored: str) -> None:
        assert short_dtg_to_iso("25/1900Z") == "2026-11-25T19:00:00Z"
        assert short_dtg_to_iso(" 07 / 0100Z ") == "2026-12-07T01:00:00Z"

    def test_anchor_year_month_keeps_month(self) -> None:
        token = push_bulletin_anchor("2026-12")
        try:
            assert short_dtg_to_iso("31/1200Z") == "2026-12-31T12:00:00Z"
        finally:
            pop_bulletin_anchor(token)

    def test_no_anchor_uses_current_utc_date(self, fixed_today: date) -> None:
        assert short_dtg_to_iso("05/0100Z") == "2026-12-05T01:00:00Z"
        assert short_dtg_to_iso("25/1900Z") == "2026-11-25T19:00:00Z"

    def test_no_anchor_impossible_day_names_the_month(self, fixed_today: date) -> None:
        with pytest.raises(ImpossibleTacDay, match="Day 31 is not a day in November 2026"):
            short_dtg_to_iso("31/1200Z")

    def test_non_short_tokens_return_none(self, anchored: str) -> None:
        assert short_dtg_to_iso("20040925/1900Z") is None
        assert short_dtg_to_iso("BAD") is None
        assert short_dtg_to_iso("") is None


class TestParsersAcceptShortDtg:
    def test_tca_short_dtg_and_nxt_msg(self, anchored: str) -> None:
        ir = parse_tca(
            "TC ADVISORY\n"
            "DTG: 25/1900Z\n"
            "TCAC: YUFO\n"
            "TC: GLORIA\n"
            "ADVISORY NR: 2026/13\n"
            "OBS PSN: 25/1800Z N2706 W07306\n"
            "MAX WIND: 22MPS\n"
            "NXT MSG: 25/2000Z\n"
        )
        assert ir["issue_time"] == "2026-11-25T19:00:00Z"
        assert ir["observation_time"] == "2026-11-25T18:00:00Z"
        assert ir["next_advisory_time"] == "2026-11-25T20:00:00Z"

    def test_tca_explicit_year_is_kept(self, anchored: str) -> None:
        ir = parse_tca("TC ADVISORY\nDTG: 20040925/1900Z\nOBS PSN: 25/1800Z N2706 W07306\n")
        assert ir["issue_time"] == "2004-09-25T19:00:00Z"

    def test_tca_bad_dtg_still_rejected(self, anchored: str) -> None:
        with pytest.raises(ValueError, match="unable to parse TCA DTG"):
            parse_tca("TC ADVISORY\nDTG: BAD\n")

    def test_vaa_short_dtg(self, anchored: str) -> None:
        ir = parse_vaa(
            "VA ADVISORY\n"
            "DTG: 07/0130Z\n"
            "VAAC: TOKYO\n"
            "VOLCANO: KARYMSKY 1000-13\n"
            "PSN: N5403 E15927\n"
            "OBS VA DTG: 07/0100Z\n"
            "NXT ADVISORY: 07/0730Z\n"
        )
        assert ir["issue_time"] == "2026-12-07T01:30:00Z"
        assert ir["next_advisory_time"] == "2026-12-07T07:30:00Z"

    def test_swxa_short_dtg(self, anchored: str) -> None:
        ir = parse_swxa(
            "SWX ADVISORY\n"
            "DTG: 07/0100Z\n"
            "SWXC: DONLON\n"
            "ADVISORY NR: 2026/1\n"
            "SWX EFFECT: HF COM MOD\n"
            "OBS SWX: 07/0100Z HNH HSH E18000 - W18000\n"
            "RMK: NIL\n"
            "NXT ADVISORY: 07/0700Z\n"
        )
        assert ir["issue_time"] == "2026-12-07T01:00:00Z"

    def test_swxa_bad_dtg_still_rejected(self, anchored: str) -> None:
        with pytest.raises(ValueError, match="SWXA missing/invalid DTG"):
            parse_swxa("SWX ADVISORY\nDTG: BAD\n")

    def test_vona_short_dtg(self, anchored: str) -> None:
        ir = parse_vona(
            "VONA\n"
            "DTG: 07/0130Z\n"
            "VOLCANO: KARYMSKY 1000-13\n"
            "PSN: N5403 E15927\n"
            "AREA: KAMCHATKA\n"
            "SOURCE ELEV: 1536M AMSL\n"
            "NOTICE NR: 2026/4\n"
            "CURRENT COLOUR CODE: YELLOW\n"
            "PREVIOUS COLOUR CODE: ORANGE\n"
            "SVO: KVERT\n"
            "ADVISORY NR: 2026/1\n"
        )
        assert ir["issue_time"] == "2026-12-07T01:30:00Z"

    def test_vona_bad_dtg_still_rejected(self, anchored: str) -> None:
        with pytest.raises(ValueError, match="VONA missing/invalid DTG"):
            parse_vona("VONA\nDTG: BAD\n")
