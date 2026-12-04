"""TC-EV-PWX-REWX-RMK-001 - present / recent weather x remarks convert matrix.

Caribbean / CMO questionnaire item: inclusion of TS, VCSH, VCTS, RETS, RESH,
and remarks. Combinatorial locks for convert success, validation failure,
and remarks include/exclude mutation. Decode/lint siblings live in
``tac-decoding`` / ``tac-validate``. [Corpus: product §F6] [Corpus: product §F34]
[Corpus: tests] [Corpus: domain §remarks]
"""

from __future__ import annotations

from dataclasses import dataclass

import pytest

from tac2iwxxm import convert

_PWX_HREF = "http://codes.wmo.int/306/4678/{code}"
_NOTE = "Remarks after RMK/RMKS stay out of the international report."


@dataclass(frozen=True)
class PresentCase:
    """One present-weather token expected in IWXXM."""

    token: str
    code: str


@dataclass(frozen=True)
class RecentCase:
    """One recent-weather token expected in IWXXM."""

    token: str
    code: str


_PRESENT = (
    PresentCase("TS", "TS"),
    PresentCase("VCSH", "VCSH"),
    PresentCase("VCTS", "VCTS"),
)
_RECENT = (
    RecentCase("RETS", "TS"),
    RecentCase("RESH", "SH"),
)


def _metar(*, present: str = "", recent: str = "", remarks: str = "") -> str:
    """Build a minimal Caribbean-shaped METAR body."""
    wx = f" {present}" if present else ""
    rewx = f" {recent}" if recent else ""
    rmk = f" {remarks}" if remarks else ""
    return f"METAR TNCM 081200Z 14006KT 9999{wx} FEW020 28/24 Q1013{rewx}{rmk}="


def _assert_present(xml: str, code: str) -> None:
    assert f'presentWeather xlink:href="{_PWX_HREF.format(code=code)}"' in xml


def _assert_recent(xml: str, code: str) -> None:
    assert f'recentWeather xlink:href="{_PWX_HREF.format(code=code)}"' in xml


@pytest.mark.parametrize("present", _PRESENT, ids=lambda c: c.token)
def test_convert_success_present_weather_alone(present: PresentCase) -> None:
    """S x V+: each body present-weather token converts to Code table 4678."""
    result = convert(_metar(present=present.token), product="METAR", bulletin_date="2026-10-08")
    assert result.ok
    assert result.xml is not None
    _assert_present(result.xml, present.code)


@pytest.mark.parametrize("recent", _RECENT, ids=lambda c: c.token)
def test_convert_success_recent_weather_alone(recent: RecentCase) -> None:
    """S x V+: RETS / RESH convert to recentWeather (RESH → SH, not SHUP)."""
    result = convert(_metar(recent=recent.token), product="METAR", bulletin_date="2026-10-08")
    assert result.ok
    assert result.xml is not None
    _assert_recent(result.xml, recent.code)
    assert "SHUP" not in result.xml


@pytest.mark.parametrize("present", _PRESENT, ids=lambda c: f"pwx-{c.token}")
@pytest.mark.parametrize("recent", _RECENT, ids=lambda c: f"rewx-{c.token}")
def test_convert_success_present_times_recent(present: PresentCase, recent: RecentCase) -> None:
    """S x V+: present x recent permutations keep both IWXXM associations."""
    tac = _metar(present=present.token, recent=recent.token)
    result = convert(tac, product="METAR", bulletin_date="2026-10-08")
    assert result.ok
    assert result.xml is not None
    _assert_present(result.xml, present.code)
    _assert_recent(result.xml, recent.code)


@pytest.mark.parametrize("present", _PRESENT, ids=lambda c: c.token)
def test_annex3_remarks_excluded_keeps_body_weather(present: PresentCase) -> None:
    """S x M(remarks profile default): body PWX kept; RMK excluded on annex3."""
    tac = _metar(present=present.token, recent="RETS", remarks="RMK VCSH-N")
    result = convert(tac, product="METAR", profile="annex3", bulletin_date="2026-10-08")
    assert result.ok
    assert result.xml is not None
    _assert_present(result.xml, present.code)
    _assert_recent(result.xml, "TS")
    excluded = next(issue for issue in result.issues if issue.code == "REMARKS_EXCLUDED")
    assert excluded.message == _NOTE
    assert excluded.location == "remarks"


def test_remarks_mutation_include_national_remarks_toggle() -> None:
    """M update: include_national_remarks true keeps US remarks; false drops them."""
    tac = _metar(present="VCSH", recent="RESH", remarks="RMK AO2 VCSH-N")
    kept = convert(
        tac,
        product="METAR",
        profile="US_FAA_NWS",
        include_national_remarks=True,
        bulletin_date="2026-10-08",
    )
    omitted = convert(
        tac,
        product="METAR",
        profile="US_FAA_NWS",
        include_national_remarks=False,
        bulletin_date="2026-10-08",
    )
    assert kept.ok
    assert omitted.ok
    assert kept.xml is not None
    assert omitted.xml is not None
    _assert_present(kept.xml, "VCSH")
    _assert_recent(kept.xml, "SH")
    _assert_present(omitted.xml, "VCSH")
    _assert_recent(omitted.xml, "SH")
    assert any(i.code == "REMARKS_EXCLUDED" for i in omitted.issues)
    assert not any(i.code == "REMARKS_EXCLUDED" for i in kept.issues)


def test_validation_failure_unknown_recent_left_out() -> None:
    """F x V-: unknown RE* body is not emitted as recentWeather."""
    tac = _metar(present="TS", recent="REFOO")
    result = convert(tac, product="METAR", bulletin_date="2026-10-08")
    assert result.ok
    assert result.xml is not None
    _assert_present(result.xml, "TS")
    assert "recentWeather" not in result.xml
    assert "REFOO" not in result.xml


def test_remark_only_vicinity_is_not_body_present_weather() -> None:
    """V+ business rule: RMK-only VCSH is not body presentWeather on annex3."""
    tac = _metar(remarks="RMK VCSH S")
    result = convert(tac, product="METAR", profile="annex3", bulletin_date="2026-10-08")
    assert result.ok
    assert result.xml is not None
    assert "presentWeather" not in result.xml
    assert "4678/VCSH" not in result.xml
    assert any(i.code == "REMARKS_EXCLUDED" for i in result.issues)
