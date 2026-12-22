"""Dissemination packaging / eDIS posture guards (no NNNN on IWXXM; eDIS TAC-only).

[Corpus: docs/dissemination-posture.md] [Corpus: integration] [Corpus: tests]
evolve-auto matrix: create/update packaging success|failure x validation.
"""

from __future__ import annotations

import pytest
from dissemination.edis import EdisParams, build_edis_message
from dissemination.packaging import apply_exchange_packaging, wrap_global_afs_collect
from tac2iwxxm.iwxxm_guards import NNNN_ON_IWXXM_REFUSED

_MEMBER_XML = (
    '<iwxxm:METAR xmlns:iwxxm="http://icao.int/iwxxm/2025-2" gml:id="uuid.member"><iwxxm:observation/></iwxxm:METAR>'
)


def _edis_params() -> EdisParams:
    return EdisParams(
        smtp_host="smtp.gateway.example.test",
        mail_from="publisher@example.test",
        mail_to="rth@gateway.example.test",
        tt="SA",
        aa="US",
        ii="31",
        cccc="KZNY",
        yygggg="121200",
    )


def test_packaging_create_collect_success_without_nnnn() -> None:
    """Create + validation pass: COLLECT wrap keeps clean IWXXM (no NNNN)."""
    packaged = apply_exchange_packaging(
        _MEMBER_XML,
        exchange_profile="GLOBAL_AFS",
        bulletin_identifier="A_LAUS31KZNY121200.xml",
    )
    assert "NNNN" not in packaged
    assert "MeteorologicalBulletin" in packaged
    assert _MEMBER_XML in packaged


def test_packaging_rejects_nnnn_on_member_xml() -> None:
    """Create + validation fail: packaging refuses AFTN NNNN on IWXXM input."""
    dirty = _MEMBER_XML + "\nNNNN\n"
    with pytest.raises(ValueError, match="NNNN") as exc:
        apply_exchange_packaging(dirty, exchange_profile="GLOBAL_AFS")
    assert str(exc.value) == NNNN_ON_IWXXM_REFUSED


def test_wrap_collect_rejects_nnnn() -> None:
    """Mutation create fail: wrap_global_afs_collect refuses NNNN."""
    with pytest.raises(ValueError, match="NNNN"):
        wrap_global_afs_collect(_MEMBER_XML + "NNNN")


def test_packaging_already_collect_update_pass() -> None:
    """Update-equivalent (idempotent re-package): COLLECT input stays clean."""
    first = wrap_global_afs_collect(_MEMBER_XML, bulletin_identifier="A_LAUS31.xml")
    second = apply_exchange_packaging(first, exchange_profile="GLOBAL_AFS")
    assert second == first
    assert "NNNN" not in second


def test_packaging_unknown_profile_failure() -> None:
    """Failure mode: unknown exchange profile rejected (validation fail)."""
    with pytest.raises(ValueError, match="unknown exchange profile"):
        apply_exchange_packaging(_MEMBER_XML, exchange_profile="NOT_A_PROFILE")


def test_edis_tac_body_success() -> None:
    """Success: eDIS accepts TAC alphanumeric body (backup path)."""
    msg = build_edis_message(
        _edis_params(),
        tac_body="METAR KJFK 121151Z 18008KT 10SM FEW250 22/12 A3012=",
    )
    assert msg.startswith("SAUS31 KZNY 121200")
    assert "METAR KJFK" in msg


def test_edis_rejects_iwxxm_xml_body() -> None:
    """Validation fail: eDIS refuses IWXXM XML until NWS confirms ingest."""
    with pytest.raises(ValueError, match="TAC only"):
        build_edis_message(_edis_params(), tac_body=_MEMBER_XML)


def test_edis_rejects_collect_xml_body() -> None:
    """Validation fail: COLLECT IWXXM is not an eDIS payload."""
    collect = wrap_global_afs_collect(_MEMBER_XML, bulletin_identifier="A_LA.xml")
    with pytest.raises(ValueError, match="TAC only"):
        build_edis_message(_edis_params(), tac_body=collect)


def test_edis_empty_body_rejected() -> None:
    """Delete/empty equivalent: empty TAC body rejected."""
    with pytest.raises(ValueError, match="non-empty"):
        build_edis_message(_edis_params(), tac_body="   ")
