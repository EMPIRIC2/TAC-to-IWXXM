"""Dissemination posture - no AFTN NNNN on IWXXM; L-series A_...xml.gz emit.

[Corpus: docs/dissemination-posture.md] [Corpus: product] [Corpus: tests]
evolve-auto matrix: success / failure / validation permutations.
"""

from __future__ import annotations

from datetime import UTC, datetime

import pytest

from tac2iwxxm import (
    NNNN_ON_IWXXM_REFUSED,
    convert,
    iwxxm_filename,
    iwxxm_has_aftn_nnnn,
    map_t1t2,
    parse_ahl,
    refuse_nnnn_on_iwxxm,
)

_CLEAN_XML = (
    '<?xml version="1.0" encoding="UTF-8"?>\n'
    '<iwxxm:METAR xmlns:iwxxm="http://icao.int/iwxxm/2025-2" gml:id="uuid.m">'
    "<iwxxm:observation/></iwxxm:METAR>"
)
_BULLETIN = "SAUS31 KZNY 121200\nMETAR KJFK 121151Z 18012KT 9999 FEW020 15/07 Q1013=\n"


def test_refuse_nnnn_accepts_clean_iwxxm() -> None:
    """V+ / success: clean IWXXM passes the guard unchanged."""
    assert refuse_nnnn_on_iwxxm(_CLEAN_XML) == _CLEAN_XML
    assert iwxxm_has_aftn_nnnn(_CLEAN_XML) is False
    assert iwxxm_has_aftn_nnnn("") is False
    assert iwxxm_has_aftn_nnnn("   ") is False


@pytest.mark.parametrize(
    "dirty",
    [
        _CLEAN_XML + "\nNNNN\n",
        _CLEAN_XML + "NNNN",
        _CLEAN_XML + "\r\nNNNN\r\n",
        "NNNN\n" + _CLEAN_XML,
    ],
)
def test_refuse_nnnn_rejects_aftn_terminator(dirty: str) -> None:
    """V- / failure: AFTN NNNN on IWXXM is refused."""
    assert iwxxm_has_aftn_nnnn(dirty) is True
    with pytest.raises(ValueError, match="NNNN") as exc:
        refuse_nnnn_on_iwxxm(dirty)
    assert str(exc.value) == NNNN_ON_IWXXM_REFUSED


def test_convert_success_emits_clean_xml_without_nnnn() -> None:
    """Create+validation pass: convert IWXXM has no NNNN trailer."""
    result = convert(_BULLETIN, product="METAR", profile="ICAO_2025", iwxxm_version="2025-2")
    assert result.ok is True, result.issues
    xml = result.xml or ""
    assert xml.strip().startswith("<?xml") or "<iwxxm:" in xml
    assert not iwxxm_has_aftn_nnnn(xml)
    assert "NNNN" not in xml.rstrip()[-12:]
    refuse_nnnn_on_iwxxm(xml)


def test_convert_suggested_filename_l_series_xml_gz() -> None:
    """Success path: guideline name uses LA (not SA) and ends in .xml.gz."""
    result = convert(_BULLETIN, product="METAR", profile="ICAO_2025", iwxxm_version="2025-2")
    name = result.suggested_filename or ""
    assert name.startswith("A_LAUS31KZNY121200")
    assert name.endswith(".xml.gz")
    assert not name.startswith("A_SA")


@pytest.mark.parametrize(
    ("ahl", "expected_tt"),
    [
        ("SAUS31 KZNY 121200", "LA"),
        ("SPUS31 KZNY 121200", "LP"),
        ("FCUS31 KZNY 121200", "LC"),
        ("FTUS31 KZNY 121200", "LT"),
        ("WSUS31 KKCI 121200", "LS"),
        ("WAUS31 KKCI 121200", "LW"),
    ],
)
def test_iwxxm_filename_l_series_mapping(ahl: str, expected_tt: str) -> None:
    """Validation success: T1T2 map and A_…xml.gz stem for L-series products."""
    parts = parse_ahl(ahl)
    assert map_t1t2(parts.tt) == expected_tt
    assert parts.iwxxm_tt == expected_tt
    name = iwxxm_filename(parts, issued_at=datetime(2026, 12, 5, 12, 0, tzinfo=UTC), gzip=True)
    assert name.startswith(f"A_{expected_tt}")
    assert name.endswith(".xml.gz")
    assert "_C_" in name


def test_iwxxm_filename_rejects_inventing_nnnn_suffix() -> None:
    """Failure mode: filename helper never appends NNNN; only .xml / .xml.gz."""
    parts = parse_ahl("SAUS31 KZNY 121200")
    name = iwxxm_filename(parts, issued_at=datetime(2026, 12, 5, 12, 0, tzinfo=UTC), gzip=True)
    assert "NNNN" not in name
    assert name.endswith(".xml.gz")
