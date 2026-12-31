"""Wire alias removal matrix after 2026-10-31 cutover (issue #1025).

Wire/HTTP reject annex3. Convert may still accept that emit key for
engine dispatch (allow_emit_key). [Corpus: domain] [Corpus: product F35]
"""

from __future__ import annotations

from pathlib import Path

import pytest
from tac2iwxxm.profile_registry import (
    known_semantic_profile_ids,
    resolve_semantic_profile,
)

from tac2iwxxm import convert

FIXTURES = Path(__file__).resolve().parent / "fixtures" / "annex3_golden"
METAR = (FIXTURES / "metar_basic.tac").read_text(encoding="utf-8")


def test_s_convert_icao_2025_ok() -> None:
    result = convert(METAR, product="METAR", profile="ICAO_2025")
    assert result.ok
    assert result.deprecated_alias_used is False
    assert result.semantic_profile == "icao_2025"
    assert result.profile == "annex3"


def test_s_resolve_create_canonical() -> None:
    resolved = resolve_semantic_profile("ICAO_2025")
    assert resolved is not None
    assert resolved.alias_used is False


@pytest.mark.parametrize("alias", ["annex3", "iwxxm_us", "US_FAA_NWS", "CA_ECCC"])
def test_f_v_alias_rejected_on_wire_resolve(alias: str) -> None:
    """Wire resolve (no emit-key escape) rejects former aliases and national ids."""
    assert resolve_semantic_profile(alias) is None
    assert alias not in known_semantic_profile_ids()


def test_s_emit_key_still_converts_for_engine() -> None:
    """Library convert accepts the emit key for engine dispatch (not a wire alias)."""
    result = convert(METAR, product="METAR", profile="annex3")
    assert result.ok
    assert result.deprecated_alias_used is False


@pytest.mark.parametrize("profile", ["NOT_A_PROFILE", "US_FAA_NWS", "iwxxm_us", "ca_eccc"])
def test_f_unknown_profile_rejected(profile: str) -> None:
    result = convert(METAR, product="METAR", profile=profile)
    assert not result.ok
    assert result.issues[0].code == "UNSUPPORTED_PROFILE"


def test_m_update_canonical_stable() -> None:
    first = resolve_semantic_profile("ICAO_2025")
    second = resolve_semantic_profile("icao_2025")
    assert first == second


def test_m_delete_aliases_absent_from_known_ids() -> None:
    known = known_semantic_profile_ids()
    assert "annex3" not in known
    assert "icao_2025" in known


def test_emit_key_resolve_opt_in() -> None:
    resolved = resolve_semantic_profile("annex3", allow_emit_key=True)
    assert resolved is not None
    assert resolved.canonical == "icao_2025"
    assert resolved.alias_used is False
