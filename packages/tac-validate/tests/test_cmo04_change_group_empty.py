"""CMO-04: TEMPO/BECMG without conditions must be flagged.

Lint emits ``EMPTY_CHANGE_GROUP`` (error). Catalog also keeps the CMO test-log
stub id ``CHANGE_GROUP_EMPTY`` (warning) for operator docs.

[Corpus: product §F15] [Corpus: product §F20] [Corpus: domain]
"""

from __future__ import annotations

from tac_validate import lint
from tac_validate.issue_registry import by_code

_EMPTY_TEMPO = "TAF TGPY 081600Z 0818/0918 11014KT 9999 FEW020 PROB40 TEMPO 0904/0910="
_EMPTY_BECMG = "TAF TTPP 081600Z 0818/0918 10012KT 9999 SCT022 BECMG 0900/0902="
_OK = "TAF TTPP 081600Z 0818/0918 10012KT 9999 SCT022 TEMPO 0906/0912 7000 SHRA FEW012CB="


def test_cmo04_catalog_stub_change_group_empty() -> None:
    stub = by_code("CHANGE_GROUP_EMPTY")
    assert stub.severity == "warning"
    assert "change" in stub.tags or "taf" in stub.tags


def test_cmo04_empty_tempo_emits_empty_change_group() -> None:
    codes = {i.code for i in lint(_EMPTY_TEMPO, product="TAF").issues}
    assert "EMPTY_CHANGE_GROUP" in codes


def test_cmo04_empty_becmg_emits_empty_change_group() -> None:
    codes = {i.code for i in lint(_EMPTY_BECMG, product="TAF").issues}
    assert "EMPTY_CHANGE_GROUP" in codes


def test_cmo04_well_formed_tempo_clean() -> None:
    codes = {i.code for i in lint(_OK, product="TAF").issues}
    assert "EMPTY_CHANGE_GROUP" not in codes
    assert "CHANGE_GROUP_EMPTY" not in codes
