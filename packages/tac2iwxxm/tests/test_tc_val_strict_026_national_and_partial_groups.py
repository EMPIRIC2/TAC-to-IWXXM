"""TC-VAL-STRICT-026: six groups that were lost, or named as lost while the IWXXM had them.

Spec: docs/test-plan.csv TC-VAL-STRICT-026.
[Corpus: tests] [Corpus: product §F6] [Corpus: domain]
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

import pytest
from iwxxm_validate import validate_iwxxm
from tac2iwxxm.completeness import lost_words

from tac2iwxxm import ConvertResult, convert

sys.path.insert(0, str(Path(__file__).parent / "fixtures"))

from advisory_line_helpers import VAA
from left_out_text_helpers import left_out

ICAO = {"profile": "annex3", "iwxxm_version": "2025-2"}


def _lost(result: ConvertResult, tac: str) -> list[str]:
    """Text of each warning that part of the report is not in the IWXXM."""
    issues = [issue for issue in result.issues if issue.code == "TAC_GROUP_NOT_CONVERTED"]
    return [*left_out(result, tac), *(tac[issue.start : issue.end] for issue in issues)]


def _convert(tac: str, product: str, options: dict[str, str]) -> tuple[ConvertResult, str]:
    """Convert, and make sure that the document obeys the schema and the rules of the profile."""
    result = convert(tac, product=product, **options)
    xml = str(result.xml)
    report = validate_iwxxm(xml, iwxxm_version=options["iwxxm_version"], profile=options["profile"])
    assert [issue.message for issue in report.issues if issue.severity == "error"] == []
    return result, xml


def _convective(text: str) -> str:
    return (
        "MKCC CONVECTIVE SIGMET 11C VALID UNTIL 091055Z NE SD "
        f"FROM 30NNE FSD-60S OBH-60SE SNY-80W ANW-30NNE FSD {text}. TOPS ABV FL450.="
    )


@pytest.mark.parametrize("shape", ["AREA", "LINE", "ISOL"])
@pytest.mark.parametrize("kind", ["TS", "SEV TS", "EMBD TS", "SEV EMBD TS"])
def test_convective_hazard_is_named_as_left_out(shape: str, kind: str) -> None:
    tac = _convective(f"{shape} {kind} MOV FROM 21055KT")
    result, xml = _convert(tac, "SIGMET", ICAO)
    assert '<iwxxm:directionOfMotion uom="deg">210</iwxxm:directionOfMotion>' in xml
    assert '<iwxxm:speedOfMotion uom="[kn_i]">55</iwxxm:speedOfMotion>' in xml
    assert f"{shape} {kind}" in left_out(result, tac)


def test_convective_hazard_of_another_shape_is_named_as_left_out() -> None:
    tac = _convective("DVLPG TS MOV FROM 21055KT")
    assert "DVLPG TS" in left_out(convert(tac, product="SIGMET"), tac)


METAR = "METAR TTPP 111800Z 09012KT 9999 R27///// FEW022 31/24 Q1013 NOSIG="


@pytest.mark.parametrize("version", ["2025-2", "2023-1"])
def test_runway_with_no_visual_range(version: str) -> None:
    result, xml = _convert(METAR, "METAR", {"profile": "annex3", "iwxxm_version": version})
    assert "<aixm:designator>27</aixm:designator>" in xml
    assert _lost(result, METAR) == []
    without = re.sub(r"<iwxxm:rvr>.*?</iwxxm:rvr>", "", xml, flags=re.DOTALL)
    assert without != xml
    assert [word.group() for word in lost_words(METAR, "METAR", without)] == ["R27/////"]


def _space_weather(effect: str, observed: str) -> str:
    return (
        "SWX ADVISORY\nDTG: 20201108/0100Z\nSWXC: DONLON\n"
        f"SWX EFFECT: {effect}\nADVISORY NR: 2020/1\nOBS SWX: 08/0100Z {observed}\n"
        "FCST SWX +6 HR: 08/0700Z NO SWX EXP\nFCST SWX +12 HR: 08/1300Z NO SWX EXP\n"
        "FCST SWX +18 HR: 08/1900Z NO SWX EXP\nFCST SWX +24 HR: 09/0100Z NO SWX EXP\n"
        "RMK: SWX EVENT IMPACTING LOWER HF COM MOD FREQ BAND.\n"
        "NXT ADVISORY: WILL BE ISSUED BY 20201108/0700Z="
    )


@pytest.mark.parametrize(
    ("observed", "lost"),
    [
        ("SEV MNH EQN EQS MSH DAYSIDE MOD NIGHTSIDE", []),
        # MOD in the remarks is not the intensity of a region.
        ("SEV MNH EQN EQS MSH DAYSIDE", ["MOD"]),
    ],
)
def test_space_weather_intensity_of_the_effect(observed: str, lost: list[str]) -> None:
    tac = _space_weather("HF COM MOD", observed)
    assert _lost(convert(tac, product="SWXA"), tac) == lost


def test_lost_intensity_of_a_region_is_still_named() -> None:
    tac = _space_weather("HF COM MOD", "SEV MNH EQN EQS MSH DAYSIDE MOD NIGHTSIDE")
    xml = str(convert(tac, product="SWXA").xml)
    broken = re.sub("<iwxxm:intensity>MOD</iwxxm:intensity>", "", xml)
    assert broken != xml
    assert [word.group() for word in lost_words(tac, "SWXA", broken)] == ["MOD"]


def test_space_weather_text_without_an_effect_line() -> None:
    assert [word.group() for word in lost_words("OBS SWX: SEV", "SWXA", "<a>x</a>")] == ["SEV"]


def _ash(kind: str, cloud: str) -> str:
    tac, count = re.subn(
        r"(?m)^(?:OBS|EST) VA DTG:.*\n(?:OBS|EST) VA CLD:.*\n(?:[ \t]+.*\n)*",
        f"{kind} VA DTG: 11/1720Z\n{kind} VA CLD: {cloud}\n",
        VAA,
    )
    assert count == 1
    return tac
