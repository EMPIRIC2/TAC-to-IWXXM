"""EV-ahl-autofill: infer_operator_ahl + prepare_text_with_operator_ahl matrix.

[Corpus: domain §AHL] [Corpus: product F6]
"""

from __future__ import annotations

import pytest
from tac2iwxxm.bulletin.operator_heading import _try_parse_normalized_line

from tac2iwxxm import (
    BulletinSplitError,
    infer_operator_ahl,
    normalize_ahl_line,
    prepare_text_with_operator_ahl,
    split_bulletin,
)

METAR_BODY = "METAR KZNY 121200Z 14006KT 9999 FEW020 28/24 Q1013="
SPECI_BODY = "SPECI SYCJ 261029Z VRB02KT 3000 BR FEW014 25/24 Q1012 NOSIG="


def test_s_vplus_infer_from_first_line() -> None:
    """S + V+: embedded valid AHL line is inferred."""
    text = f"SAGY31 SYCJ 261029\n{SPECI_BODY}"
    assert infer_operator_ahl(text) == "SAGY31 SYCJ 261029"


def test_s_vplus_build_from_bar_fields_and_obs_time() -> None:
    """S + V+: TTAAii + CCCC + ddhhmm from TAC observation."""
    inferred = infer_operator_ahl(
        SPECI_BODY,
        product="SPECI",
        bulletin_id="SAGY31",
        issuing_center="SYCJ",
    )
    assert inferred == "SAGY31 SYCJ 261029"


def test_vminus_infer_returns_none_without_obs_time() -> None:
    """V-: cannot build without YYGGgg source."""
    assert infer_operator_ahl("NOT TAC", bulletin_id="SAGY31", issuing_center="SYCJ") is None


def test_m_update_prepare_strips_invalid_ahl_shaped_first_line() -> None:
    """M: invalid spaced heading peeled; operator AHL prefixes body."""
    bad = "SAUS31 KZNY 12120\n" + METAR_BODY
    prepared = prepare_text_with_operator_ahl(bad, "SAUS31 KZNY 121200")
    split = split_bulletin(prepared, product="METAR")
    assert split.meta.ahl == "SAUS31 KZNY 121200"
    assert METAR_BODY in prepared


def test_f_prepare_malformed_operator_ahl_raises() -> None:
    """F: invalid operator override rejected."""
    with pytest.raises(BulletinSplitError):
        prepare_text_with_operator_ahl(SPECI_BODY, "NOT-AN-AHL")


def test_s_normalize_collapses_spaces() -> None:
    """S: normalize matches operator spacing rules."""
    assert normalize_ahl_line("  saus31   kzny  121200 ") == "SAUS31 KZNY 121200"


def test_m_delete_operator_ahl_noop() -> None:
    """M/delete: empty operator leaves text unchanged."""
    assert prepare_text_with_operator_ahl(SPECI_BODY, "") == SPECI_BODY
    assert prepare_text_with_operator_ahl(SPECI_BODY, None) == SPECI_BODY


def test_s_empty_text_infer_and_prepare() -> None:
    """S: blank paste returns early without inferring."""
    assert infer_operator_ahl("\n\n") is None
    assert prepare_text_with_operator_ahl("\n\n", "SAUS31 KZNY 121200").startswith("SAUS31")


def test_s_prepare_headerless_without_peel() -> None:
    """S: headerless body is prefixed when opening line is not AHL-shaped."""
    prepared = prepare_text_with_operator_ahl(METAR_BODY, "SAUS31 KZNY 121200")
    assert prepared.startswith("SAUS31 KZNY 121200\nMETAR")


def test_vminus_try_parse_whitespace_only_line() -> None:
    """V-: whitespace-only heading candidates do not parse."""
    assert _try_parse_normalized_line("   ") is None
