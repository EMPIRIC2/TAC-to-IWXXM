"""TC-VAL-STRICT-023 - a METAR or SPECI bulletin with no ``=`` keeps each report.

A missing terminator is advisory. The converter must not reject the bulletin as
``empty_bulletin``, and must not join two reports into one.

Spec: docs/test-plan.csv TC-VAL-STRICT-023.
[Corpus: tests] [Corpus: api] [Corpus: product §F6]
"""

from __future__ import annotations

import pytest
from tac2iwxxm.heading_paste import reports_for_convert

from tac2iwxxm import split_bulletin

KJFK = "161200Z 12012KT 10SM FEW250 22/14 A3015"
EGLL = "161200Z 09010KT 9999 SCT030 10/05 Q1018"


@pytest.mark.parametrize(("product", "heading"), [("METAR", "SAAA00"), ("SPECI", "SPAA00")])
@pytest.mark.parametrize("end", ["", "=", "\n", " =\n"])
def test_tc_val_strict_023_one_report(product: str, heading: str, end: str) -> None:
    """One report converts with or without its terminator."""
    report = f"{product} KJFK {KJFK}{end}"
    assert split_bulletin(f"{heading} KWBC 161200\n{report}", product=product).reports == [report.strip()]


@pytest.mark.parametrize("end", ["", "="])
@pytest.mark.parametrize("last", ["", "="])
def test_tc_val_strict_023_two_reports_stay_apart(end: str, last: str) -> None:
    """A report with no terminator ends at the next report."""
    first, second = f"METAR KJFK {KJFK}{end}", f"METAR COR EGLL {EGLL}{last}"
    text = f"SAAA00 KWBC 161200\n{first}\n{second}\n"
    pasted = reports_for_convert(text, "METAR")
    assert pasted is not None
    assert pasted.reports == ((first, text.index(first)), (second, text.index(second)))


def test_tc_val_strict_023_a_speci_ends_a_metar() -> None:
    """The product still selects its own reports from a mixed bulletin."""
    text = f"SAAA00 KWBC 161200\nMETAR KJFK {KJFK}\nSPECI EGLL {EGLL}"
    assert split_bulletin(text, product="METAR").reports == [f"METAR KJFK {KJFK}"]
