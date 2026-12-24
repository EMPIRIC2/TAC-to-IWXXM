"""TC-VAL-STRICT-026: six groups that were lost, or named as lost while the IWXXM had them.

Spec: docs/test-plan.csv TC-VAL-STRICT-026.
[Corpus: tests] [Corpus: product §F6] [Corpus: domain]
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

import pytest
from iwxxm_validate import rust_available, validate_iwxxm
from tac2iwxxm.completeness import lost_words

from tac2iwxxm import ConvertResult, convert

sys.path.insert(0, str(Path(__file__).parent / "fixtures"))

from advisory_line_helpers import FIXTURES, VAA
from left_out_text_helpers import left_out

US = {"profile": "iwxxm_us", "iwxxm_version": "2025-2"}
CANADA = {"profile": "ca_eccc", "iwxxm_version": "3.0.0"}
CODES = "https://codes.nws.noaa.gov/NWSI-10-811/SIGMETWeatherPhenomena/"


def _lost(result: ConvertResult, tac: str) -> list[str]:
    """Text of each warning that part of the report is not in the IWXXM."""
    issues = [issue for issue in result.issues if issue.code == "TAC_GROUP_NOT_CONVERTED"]
    return [*left_out(result, tac), *(tac[issue.start : issue.end] for issue in issues)]


def _convert(tac: str, product: str, options: dict[str, str]) -> tuple[ConvertResult, str]:
    """Convert, and make sure that the document obeys the schema and the rules of the profile."""
    result = convert(tac, product=product, **options)
    xml = str(result.xml)
    report = validate_iwxxm(xml, iwxxm_version=options["iwxxm_version"], profile=options["profile"], product=product)
    assert [issue.message for issue in report.issues if issue.severity == "error"] == []
    return result, xml


def _convective(text: str) -> str:
    return (
        "MKCC CONVECTIVE SIGMET 11C VALID UNTIL 091055Z NE SD "
        f"FROM 30NNE FSD-60S OBH-60SE SNY-80W ANW-30NNE FSD {text}. TOPS ABV FL450.="
    )


@pytest.mark.parametrize(
    ("hazard", "code"),
    [
        ("AREA TS", "AreaTS"),
        ("AREA SEV TS", "AreaSvrTS"),
        ("AREA EMBD TS", "AreaEmbeddedTS"),
        ("AREA SEV EMBD TS", "AreaSvrEmbeddedTS"),
        ("LINE TS", "LineTS"),
        ("LINE SEV TS", "LineSvrTS"),
        ("LINE EMBD TS", "LineEmbeddedTS"),
        ("LINE SEV EMBD TS", "LineSvrEmbeddedTS"),
        ("ISOL TS", "IsolatedTS"),
        ("ISOL SEV TS", "IsolatedSvrTS"),
        ("ISOL EMBD TS", "IsolatedEmbeddedTS"),
        ("ISOL SEV EMBD TS", "IsolatedSvrEmbeddedTS"),
    ],
)
def test_convective_hazard_has_its_own_code(hazard: str, code: str) -> None:
    tac = _convective(f"{hazard} MOV FROM 21055KT")
    result, xml = _convert(tac, "SIGMET", US)
    assert f'<iwxxm-us:weatherPhenomenon xlink:href="{CODES}{code}"/>' in xml
    assert 'SIGMETWeatherHazards tag="11C"' in xml
    assert '<iwxxm:directionOfMotion uom="deg">210</iwxxm:directionOfMotion>' in xml
    assert '<iwxxm:speedOfMotion uom="[kn_i]">55</iwxxm:speedOfMotion>' in xml
    assert _lost(result, tac) == []
    # The NWS list is part of the US profile only.
    assert hazard in left_out(convert(tac, product="SIGMET"), tac)


def test_convective_hazard_that_is_not_in_the_list_is_not_guessed() -> None:
    tac = _convective("DVLPG TS MOV FROM 21055KT")
    result, xml = _convert(tac, "SIGMET", US)
    assert 'SIGMETWeatherHazards tag="11C"' in xml
    assert CODES not in xml
    assert "DVLPG TS" in left_out(result, tac)


def test_convective_profile_gives_no_warning_for_what_it_writes() -> None:
    tac = _convective("AREA TS MOV FROM 21055KT")
    result = convert(tac, product="SIGMET", profile="us_nws_convective_sigmet", iwxxm_version="2025-2")
    assert f"{CODES}AreaTS" in str(result.xml)
    assert _lost(result, tac) == []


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


@pytest.mark.parametrize("kind", ["OBS", "EST"])
def test_canada_keeps_the_ash_time_when_there_is_no_observation(kind: str) -> None:
    tac = _ash(kind, "NOT AVBL")
    result = convert(tac, product="VAA", **CANADA)
    xml = str(result.xml)
    assert f"<iwxxm-ca:humanReadableText>{kind} VA DTG: 11/1720Z</iwxxm-ca:humanReadableText>" in xml
    assert "11/1720Z" not in _lost(result, tac)
    # Text for people is not in the international report, so the warning stays there.
    assert "11/1720Z" in _lost(convert(tac, product="VAA", iwxxm_version="2023-1"), tac)


def test_canada_writes_no_text_when_the_observation_has_its_time() -> None:
    assert "humanReadableText" not in str(convert(VAA, product="VAA", **CANADA).xml)


@pytest.mark.parametrize(("name", "chart"), [("airmet_gfa", "GFACN31"), ("airmet_gfa_sfc_vis", "GFACN32")])
def test_canada_writes_the_chart_of_an_airmet(name: str, chart: str) -> None:
    tac = (FIXTURES / f"profiles/CA_ECCC/AIRMET/valid/{name}.tac").read_text(encoding="utf-8")
    result = convert(tac, product="AIRMET", **CANADA)
    xml = str(result.xml)
    assert f"<iwxxm-ca:humanReadableText>{chart}</iwxxm-ca:humanReadableText>" in xml
    assert _lost(result, tac) == []


def _us_airmet(freezing_levels: str) -> str:
    return f"YUDD AIRMET 2 VALID 151520/152100 YUSO-\nYUDD SHANLON FIR MOD ICE OBS SFC/FL120 STNR NC\n{freezing_levels}"


def _levels(xml: str) -> list[tuple[str, str, str]]:
    """Height, multiple levels and kind of line of each freezing level of the AIRMET."""
    return [
        (
            (re.findall(r'<aixm:upperLimit uom="FL">(\d+)<', isopleth) or ["SFC"])[0],
            re.findall(r"multipleLevels>(\w+)<", isopleth)[0],
            (re.findall(r"<iwxxm-us:(\w+)Boundary>", isopleth) or [""])[0],
        )
        for isopleth in re.findall(r"<iwxxm-us:isopleth>.*?</iwxxm-us:isopleth>", xml, re.DOTALL)
    ]


@pytest.mark.parametrize(
    ("text", "levels", "lost"),
    [
        (
            "FRZLVL...RANGING FROM 040-120 ACRS AREA\n040 ALG SNY-ANW-30W OBH-50S FSD",
            [("40", "false", ""), ("120", "false", ""), ("40", "false", "open")],
            [],
        ),
        (
            "FRZLVL...RANGING FROM SFC-120 ACRS AREA\nSFC ALG SNY-ANW-FSD\n080 ALG SNY-ANW-FSD-SNY",
            [("SFC", "false", ""), ("120", "false", ""), ("SFC", "false", "open"), ("80", "false", "closed")],
            [],
        ),
        (
            "FRZLVL...MULT FRZLVL 015-085 BOUNDED BY SNY-ANW-FSD",
            [("15", "true", "closed"), ("85", "true", "closed")],
            [],
        ),
        ("FRZLVL...MULT FRZLVL 015-085", [("15", "true", ""), ("85", "true", "")], []),
        # A place that is not in the table, or one place only, gives no line.
        ("FRZLVL...040 ALG SNY-ZZZ-ANW", [("40", "false", "")], ["SNY-ZZZ-ANW"]),
        ("FRZLVL...040 ALG SNY", [("40", "false", "")], ["SNY"]),
        ("FRZLVL...040 ALG 12345", [("40", "false", "")], ["12345"]),
        (
            "FRZLVL...MULT FRZLVL 015-085 BOUNDED BY SNY-ZZZ-ANW",
            [("15", "true", ""), ("85", "true", "")],
            ["SNY-ZZZ-ANW"],
        ),
    ],
)
def test_freezing_levels_of_a_us_airmet(text: str, levels: list[tuple[str, str, str]], lost: list[str]) -> None:
    tac = _us_airmet(text)
    result, xml = _convert(tac, "AIRMET", US)
    assert _levels(xml) == levels
    assert _lost(result, tac) == lost


def test_open_freezing_level_does_not_return_to_its_start() -> None:
    _, xml = _convert(_us_airmet("FRZLVL...040 ALG SNY-ANW-30W OBH-50S FSD"), "AIRMET", US)
    line = re.findall(r"openBoundary>\s*<gml:posList[^>]*>([^<]+)<", xml)[0].split()
    assert len(line) == 8
    assert line[:2] != line[-2:]


@pytest.mark.parametrize(
    "name", ["airmet_frzlvl_section", "airmet_ice_outlook", "airmet_waus_multisection", "airmet_zulu_updt_ice"]
)
def test_us_airmet_references_are_valid(name: str) -> None:
    tac = (FIXTURES / f"profiles/US_FAA_NWS/AIRMET/valid/{name}.tac").read_text(encoding="utf-8")
    result, _ = _convert(tac, "AIRMET", US)
    named = " ".join(_lost(result, tac))
    assert not re.search(r"2100-0300|2100/0300|\b(?:040|060|100|120)\b|FSD", named)


def test_outlook_period_that_is_not_in_the_document_is_named() -> None:
    tac = (FIXTURES / "profiles/US_FAA_NWS/AIRMET/valid/airmet_waus_multisection.tac").read_text(encoding="utf-8")
    xml = str(convert(tac, product="AIRMET", **US).xml)
    broken = re.sub(r"T03:00:00Z", "T04:00:00Z", xml)
    assert broken != xml
    assert "2100-0300" in [word.group() for word in lost_words(tac, "AIRMET", broken)]


def test_canada_writes_no_text_for_an_airmet_without_a_chart() -> None:
    tac = (FIXTURES / "profiles/CA_ECCC/AIRMET/valid/airmet_gfa.tac").read_text(encoding="utf-8")
    assert "humanReadableText" not in str(convert(tac.replace(" RMK GFACN31", ""), product="AIRMET", **CANADA).xml)


@pytest.mark.parametrize("name", ["airmet_gfa", "airmet_gfa_sfc_vis", "OBS", "EST"])
def test_canadian_text_is_valid(name: str) -> None:
    if not rust_available():
        pytest.skip("Canadian extensions need iwxxm_validate._rust (make build-iwxxm-validate-native)")
    if name in {"OBS", "EST"}:
        _convert(_ash(name, "NOT AVBL"), "VAA", CANADA)
    else:
        tac = (FIXTURES / f"profiles/CA_ECCC/AIRMET/valid/{name}.tac").read_text(encoding="utf-8")
        _convert(tac, "AIRMET", CANADA)
