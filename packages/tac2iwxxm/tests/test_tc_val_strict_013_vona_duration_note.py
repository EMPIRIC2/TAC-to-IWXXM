"""TC-VAL-STRICT-013: the operator is told when a VONA ``DUR`` is left out.

``iwxxm:duration`` cannot hold free text, so ``DUR: ONGOING`` gives no element.
Conversion still succeeds, with one ``VONA_DUR_UNREADABLE`` warning.

Spec: docs/test-plan.csv TC-VAL-STRICT-013.
[Corpus: product §F32] [Corpus: product §F2] [Corpus: tests]
"""

from __future__ import annotations

import pytest
from iwxxm_validate.xsd import validate_xsd

from tac2iwxxm import ConvertIssue, convert

CODE = "VONA_DUR_UNREADABLE"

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
ONSET: NIL
{dur}
VA CLD HGT: 15KM AMSL
HGT SOURCE: GRD OBSERVER
MOV: SW
CTC: DUTY VOLCANOLOGIST
RMK: NIL
NXT NOTICE: WILL BE ISSUED BY 20240223/0130Z
"""


def _notes(tac: str) -> list[ConvertIssue]:
    return [issue for issue in convert(tac, product="vona").issues if issue.code == CODE]


def test_tc_val_strict_013_unreadable_duration_gives_one_warning() -> None:
    tac = VONA.format(dur="DUR: ONGOING")
    result = convert(tac, product="vona")
    assert result.ok
    assert result.xml
    assert "<iwxxm:duration>" not in result.xml
    assert validate_xsd(result.xml, "2025-2") == []
    (note,) = [issue for issue in result.issues if issue.code == CODE]
    assert note.severity == "warning"
    assert note.location == "duration"
    assert note.message == (
        'VONA DUR "ONGOING" could not be read as hours or minutes, so the duration was left out of the IWXXM.'
    )
    assert tac[note.start : note.end] == "ONGOING"


@pytest.mark.parametrize(
    ("line", "text"),
    [
        ("DUR:\t\tABOUT A DAY", "ABOUT A DAY"),
        ("DUR: ONGOING=", "ONGOING"),
        ("DUR: 0HR", "0HR"),
        ("DUR: ONGOING SINCE\n     LAST NOTICE", "ONGOING SINCE LAST NOTICE"),
        ("DUR:\n     ONGOING", "ONGOING"),
    ],
)
def test_tc_val_strict_013_warning_names_the_text(line: str, text: str) -> None:
    (note,) = _notes(VONA.format(dur=line))
    assert f'"{text}"' in note.message


@pytest.mark.parametrize(
    "line",
    ["DUR: NIL", "DUR: NIL=", "DUR: NONE", "DUR:", "DUR: =", "RMK: NO DUR LINE", "DUR: 2HR", "DUR: 1HR 30MIN"],
)
def test_tc_val_strict_013_no_warning(line: str) -> None:
    assert _notes(VONA.format(dur=line)) == []
