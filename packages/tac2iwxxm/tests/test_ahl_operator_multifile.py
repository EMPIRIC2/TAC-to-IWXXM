"""EV-ahl-multifile-operator: apply_operator_ahl + text_has_ahl (green/red matrix).

[Corpus: domain AHL] [Corpus: tests] [Corpus: evolve-auto test-matrix]
"""

from __future__ import annotations

import pytest

from tac2iwxxm import BulletinSplitError, apply_operator_ahl, split_bulletin, text_has_ahl

METAR_BODY = "METAR KJFK 121151Z 18008KT 10SM FEW250 22/14 A3012="
AHL = "SAUS31 KZNY 121200"


def test_s_vplus_operator_ahl_prefixes_headerless_body() -> None:
    """S + V+: valid operator AHL + TAC body without heading -> split succeeds."""
    prepared = apply_operator_ahl(METAR_BODY, AHL)
    assert prepared.startswith(AHL)
    split = split_bulletin(prepared, product="METAR")
    assert split.meta.ahl == AHL
    assert split.meta.report_count == 1


def test_s_embedded_ahl_wins_over_operator() -> None:
    """S: embedded AHL is kept when operator AHL also provided."""
    embedded = f"SAUS31 KJFK 121200\n{METAR_BODY}"
    prepared = apply_operator_ahl(embedded, "SAUS31 KZNY 121200")
    assert prepared.startswith("SAUS31 KJFK 121200")
    split = split_bulletin(prepared, product="METAR")
    assert split.meta.cccc == "KJFK"


def test_vminus_malformed_operator_ahl_raises() -> None:
    """V-: invalid operator AHL rejected."""
    with pytest.raises(BulletinSplitError) as exc_info:
        apply_operator_ahl(METAR_BODY, "NOT-AN-AHL")
    assert exc_info.value.code == "bulletin_split_failed"


def test_f_empty_bulletin_after_operator_ahl() -> None:
    """F: AHL only (no TAC) -> empty_bulletin on split."""
    prepared = apply_operator_ahl("   ", AHL)
    assert prepared == AHL
    with pytest.raises(BulletinSplitError) as exc_info:
        split_bulletin(prepared, product="METAR")
    assert exc_info.value.code == "empty_bulletin"


def test_f_product_mismatch_after_operator_ahl() -> None:
    """F: SA AHL with TAF product -> split failure."""
    prepared = apply_operator_ahl(METAR_BODY, AHL)
    with pytest.raises(BulletinSplitError) as exc_info:
        split_bulletin(prepared, product="TAF")
    assert exc_info.value.code == "bulletin_split_failed"


def test_text_has_ahl_true_false() -> None:
    """V+/V- shape detection."""
    assert text_has_ahl(f"{AHL}\n{METAR_BODY}") is True
    assert text_has_ahl(METAR_BODY) is False
    assert text_has_ahl("") is False


def test_s_empty_operator_ahl_noop() -> None:
    """S: empty operator AHL leaves text unchanged."""
    assert apply_operator_ahl(METAR_BODY, "") == METAR_BODY
    assert apply_operator_ahl(METAR_BODY, None) == METAR_BODY
