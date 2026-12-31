"""TX/TN after the change groups: a note at 12 stations, an error at the others.

[Corpus: product §F20] [Corpus: tests]
"""

from __future__ import annotations

import pytest
from tac_validate import lint

# Live-campaign shaped samples (HF / post-1490).
_END_TX_TN: dict[str, str] = {
    "KBIX": (
        "TAF KBIX 301800Z 3018/3124 11012KT 9999 FEW050 SCT180 BKN250 QNH3003INS "
        "BECMG 3100/3101 07009KT 9999 SCT050 BKN180 OVC250 QNH3004INS "
        "TEMPO 3118/3124 8000 -SHRA VCTS BKN025CB OVC080 TX26/3018Z TN18/3111Z="
    ),
    "KCVS": (
        "TAF AMD KCVS 301900Z 3019/3124 15015KT 6000 -RA BR OVC004 QNH3008INS "
        "TEMPO 3019/3022 3200 BKN010 BECMG 3021/3022 15006KT 9999 NSW BKN015 "
        "TX22/3020Z TN12/3112Z="
    ),
    "KDOV": (
        "TAF KDOV 301800Z 3018/3124 30012KT 9999 FEW050 QNH3001INS "
        "BECMG 3100/3101 28009KT 9999 SCT050 QNH3005INS "
        "TX20/3019Z TN08/3111Z="
    ),
    "KGRK": (
        "TAF KGRK 301600Z 3016/3122 08009KT 9999 VCSH SCT060 OVC110 QNH3008INS "
        "BECMG 3017/3018 08009KT 8000 -SHRA SCT020 OVC040 QNH3002INS "
        "TX28/3018Z TN16/3110Z="
    ),
    "KNID": (
        "TAF KNID 302300Z 3023/3123 25010KT 9999 SCT050 QNH2998INS "
        "BECMG 3108/3109 28012KT 9999 SCT040 QNH3002INS "
        "TX24/3023Z TN12/3112Z="
    ),
    "KNYL": (
        "TAF KNYL 301800Z 3018/3124 14010KT 9999 FEW050 QNH2995INS "
        "FM310600 16012KT 9999 SCT040 QNH2998INS "
        "TX25/3118Z TN18/3111Z LAST NO AMDS="
    ),
    "KPOE": (
        "TAF AMD KPOE 301900Z 3019/0101 18008KT 9999 SCT040 QNH3005INS "
        "BECMG 3102/3103 20010KT 9999 BKN035 QNH3002INS "
        "TEMPO 3118/3124 8000 -SHRA BKN025 TX27/3019Z TN17/3111Z="
    ),
    "KSZL": (
        "TAF AMD KSZL 301900Z 3019/0101 VRB06KT 9999 FEW050 BKN250 QNH3014INS "
        "TEMPO 3100/3103 18012G18KT 4800 -TSRA OVC050CB "
        "BECMG 3103/3104 15009KT 8000 -RA BKN050 OVC090 "
        "TX26/3019Z TN14/3112Z="
    ),
    "SKBO": (
        "TAF SKBO 301700Z 3018/3118 36010KT 9999 SCT020 BKN050 "
        "FM310600 05008KT 9999 SCT018 BKN040 "
        "TX19/3119Z TN10/0110Z="
    ),
    "SEQM": (
        "TAF SEQM 301645Z 3018/3118 36012KT 9999 SCT033 SCT100 "
        "TEMPO 3021/3023 TSRA FEW023CB BKN030 "
        "BECMG 3102/3104 VRB03KT NSW SCT005 BKN020 "
        "TX22/3019Z TN10/3111Z="
    ),
    "SKBQ": (
        "TAF SKBQ 301655Z 3018/3118 01008KT 9999 SCT020 "
        "TEMPO 3018/3022 SHRA SCT025TCU "
        "BECMG 3104/3106 VRB05KT "
        "PROB30 TEMPO 3110/3113 5000 BR BKN010 "
        "TX35/3019Z TN25/3111Z="
    ),
    "SVMI": (
        "TAF SVMI 302200Z 3100/0100 09006KT 9999 SCT016 "
        "TEMPO 3100/3104 09003KT 9000 -VCDZ SCT013 SCT070 "
        "TX34/3118Z TN24/3108Z="
    ),
}

_BASE_TX_TN = "TAF LFPG 301700Z 3018/3124 27010KT CAVOK TX17/3114Z TN02/3104Z BECMG 3021/3023 4000 BR="


def _tx_tn(tac: str) -> list[tuple[str, str]]:
    issues = lint(tac, product="TAF").issues
    return [(issue.severity, issue.code) for issue in issues if "TX_TN" in issue.code]


def test_twelve_stations() -> None:
    assert len(_END_TX_TN) == 12


@pytest.mark.parametrize("icao", sorted(_END_TX_TN))
def test_listed_station_gets_a_note(icao: str) -> None:
    assert _tx_tn(_END_TX_TN[icao]) == [("info", "TX_TN_PRESENT")]


@pytest.mark.parametrize("icao", sorted(_END_TX_TN))
def test_other_station_gets_an_error(icao: str) -> None:
    assert _tx_tn(_END_TX_TN[icao].replace(icao, "KJFK")) == [("error", "INVALID_TX_TN")]


def test_base_forecast_tx_tn_is_a_note() -> None:
    assert _tx_tn(_BASE_TX_TN) == [("info", "TX_TN_PRESENT")]
