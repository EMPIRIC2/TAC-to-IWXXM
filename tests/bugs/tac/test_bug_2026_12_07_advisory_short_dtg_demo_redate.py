"""BUG-2026-12-07 — advisory dates must follow the time of conversion.

The TCA demo (WMO A2-2) converted to 2004 on the live workbench. Its TAC carries
``DTG: 20040925/1900Z``, so the converter was faithful, but a ``DD/HHMMZ`` DTG
without a year failed outright instead of resolving from the bulletin anchor or
the conversion-time UTC date like METAR / TAF day stamps. Two fixes: the
TCA / VAA / SWXA / VONA parsers resolve short DTGs through
``tac2iwxxm.time_anchor.short_dtg_to_iso``; the workbench re-dates advisory demo
bodies on load (``redateAdvisoryExample``) while explicit years in real messages
stay as written. [Corpus: product §F26/F27/F28/F32] [Corpus: domain]
"""

from __future__ import annotations

from pathlib import Path

import pytest
from tac2iwxxm.slot_builders.vaa_tca import parse_tca
from tac2iwxxm.time_anchor import pop_bulletin_anchor, push_bulletin_anchor

ROOT = Path(__file__).resolve().parents[3]
FRONTEND = ROOT / "apps" / "frontend" / "src"
REDATE_UTIL = FRONTEND / "utils" / "redateAdvisoryExample.ts"
LOADER = FRONTEND / "hooks" / "useFileConverterPart4.ts"
DEPS = FRONTEND / "hooks" / "fileConverterDeps.ts"
TCA_DEMO = FRONTEND / "fixtures" / "examples" / "bodies" / "tca_a2_2.tac"
GOLDEN_TAC = (
    ROOT
    / "packages"
    / "tac2iwxxm"
    / "tests"
    / "fixtures"
    / "annex3_golden"
    / "tca_a2_2.tac"
)


class TestConverterShortDtg:
    """AC1 — a year-less advisory DTG resolves from the anchor instead of failing."""

    def test_short_dtg_resolves_from_bulletin_anchor(self) -> None:
        token = push_bulletin_anchor("2026-12-07")
        try:
            ir = parse_tca(
                "TC ADVISORY\nDTG: 25/1900Z\nTCAC: YUFO\nTC: GLORIA\n"
                "OBS PSN: 25/1800Z N2706 W07306\nNXT MSG: 25/2000Z\n"
            )
        finally:
            pop_bulletin_anchor(token)
        assert ir["issue_time"] == "2026-11-25T19:00:00Z"
        assert ir["next_advisory_time"] == "2026-11-25T20:00:00Z"

    def test_wmo_a2_2_explicit_year_is_unchanged(self) -> None:
        # Parity gate (F25 / F27): the official sample must still convert to 2004.
        token = push_bulletin_anchor("2026-12-07")
        try:
            ir = parse_tca(GOLDEN_TAC.read_text(encoding="utf-8"))
        finally:
            pop_bulletin_anchor(token)
        assert ir["issue_time"] == "2004-09-25T19:00:00Z"
        assert ir["next_advisory_time"] == "2004-09-25T20:00:00Z"

    def test_malformed_dtg_still_fails(self) -> None:
        with pytest.raises(ValueError, match="unable to parse TCA DTG"):
            parse_tca("TC ADVISORY\nDTG: BAD\n")


class TestWorkbenchDemoRedate:
    """AC2 — the workbench re-dates advisory demo bodies on load; fixtures stay WMO-exact."""

    def test_demo_fixture_is_still_the_wmo_text(self) -> None:
        assert (
            TCA_DEMO.read_text(encoding="utf-8").strip()
            == GOLDEN_TAC.read_text(encoding="utf-8").strip()
        )
        assert "DTG:                        20040925/1900Z" in TCA_DEMO.read_text(
            encoding="utf-8"
        )

    def test_loader_redates_through_deps(self) -> None:
        assert REDATE_UTIL.is_file()
        util = REDATE_UTIL.read_text(encoding="utf-8")
        assert "export function redateAdvisoryExample(" in util
        # Full DTG, day-only stamps and the advisory-number year are all shifted.
        for name in ("FULL_DTG", "DAY_HHMM", "ADVISORY_NR_LINE"):
            assert f"const {name} = /" in util, name
        assert (
            "export { redateAdvisoryExample } from '@/utils/redateAdvisoryExample';"
            in DEPS.read_text(encoding="utf-8")
        )
        loader = LOADER.read_text(encoding="utf-8")
        assert "D.redateAdvisoryExample(example.body)" in loader
        assert "const exampleTac = example.body.replace" not in loader
