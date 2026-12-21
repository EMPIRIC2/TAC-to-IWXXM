"""TC-VAL-STRICT-011: VONA ``DUR`` becomes a valid ``gml:TimePeriod``.

``iwxxm:duration`` is a ``gml:TimePeriodPropertyType``. The converter used to
write the TAC text into it (``<iwxxm:duration>2HR</iwxxm:duration>``), which
strict XSD rejects. Found when XSD validation stopped being skipped.

Spec: docs/test-plan.csv TC-VAL-STRICT-011.
[Corpus: product §F32] [Corpus: product §F2] [Corpus: tests]
"""

from __future__ import annotations

import pytest
from iwxxm_validate.xsd import validate_xsd
from tac2iwxxm.profiles.annex3_emit.vona import _iso_duration

from tac2iwxxm import convert

VONA = """VONA
DTG: 20240216/0130Z
VOLCANO: KARYMSKY 300130
PSN: N5403 E15927
AREA: RUSSIA
SOURCE ELEV: 1536M AMSL
NOTICE NR: 2021/4
CURRENT COLOUR CODE: YELLOW
PREVIOUS COLOUR CODE: ORANGE
SVO: KVERT
ACT STS: DECREASED ACT
ONSET: {onset}
DUR: {dur}
VA CLD HGT: 15KM AMSL
HGT SOURCE: GRD OBSERVER
MOV: SW
CTC: DUTY VOLCANOLOGIST
RMK: NIL
NXT NOTICE: WILL BE ISSUED BY 20240223/0130Z
"""


@pytest.mark.parametrize(
    ("text", "iso"),
    [
        ("2HR", "PT2H"),
        ("30MIN", "PT30M"),
        ("1HR 30MIN", "PT1H30M"),
        ("2 hr", "PT2H"),
        ("ONGOING", ""),
        ("", ""),
        ("0HR", ""),
    ],
)
def test_tc_val_strict_011_iso_duration(text: str, iso: str) -> None:
    assert _iso_duration(text) == iso


def test_tc_val_strict_011_duration_without_onset_is_valid() -> None:
    """ONSET NIL with DUR 2HR: a period with an unknown begin and duration PT2H."""
    xml = convert(VONA.format(onset="NIL", dur="2HR"), product="vona").xml
    assert xml
    assert "<gml:duration>PT2H</gml:duration>" in xml
    assert '<gml:beginPosition indeterminatePosition="unknown"/>' in xml
    assert "<iwxxm:duration>2HR" not in xml
    assert validate_xsd(xml, "2025-2") == []


def test_tc_val_strict_011_duration_with_onset_starts_at_onset() -> None:
    """A stated onset time is the begin of the period."""
    xml = convert(VONA.format(onset="20240216/0100Z", dur="1HR 30MIN"), product="vona").xml
    assert xml
    assert "<gml:duration>PT1H30M</gml:duration>" in xml
    assert "<gml:beginPosition>2024-02-16T01:00:00Z</gml:beginPosition>" in xml
    assert validate_xsd(xml, "2025-2") == []


def test_tc_val_strict_011_unreadable_duration_is_left_out() -> None:
    """Text with no hours or minutes cannot be a valid period, so no element is written."""
    xml = convert(VONA.format(onset="NIL", dur="ONGOING"), product="vona").xml
    assert xml
    assert "<iwxxm:duration>" not in xml
    assert validate_xsd(xml, "2025-2") == []
