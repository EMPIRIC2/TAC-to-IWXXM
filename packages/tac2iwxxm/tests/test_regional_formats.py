"""Report formats of single countries that the converter reads, and writes as plain ICAO IWXXM.

[Corpus: tests] [Corpus: product §F6]
"""

from __future__ import annotations

from pathlib import Path

import pytest
from iwxxm_validate import validate
from tac2iwxxm.slot_builders.sigmet_airmet import parse_airmet, parse_sigmet
from tac2iwxxm.slot_builders.sigmet_airmet.conus_airmet import _phenomenon_from_conus_for_text, _strip_conus_airmet_lead
from tac2iwxxm.slot_builders.taf import parse_taf

from tac2iwxxm import convert

FIXTURES = Path(__file__).resolve().parent / "fixtures" / "regional_formats"


def _tac(name: str) -> str:
    return (FIXTURES / f"{name}.tac").read_text(encoding="utf-8")


def _wst(*, until: str, body_tail: str, unit: str = "MKCC ", ahl: str = "") -> str:
    return (
        f"{ahl}{unit}CONVECTIVE SIGMET 11C VALID UNTIL {until} NE SD "
        f"FROM 30NNE FSD-60S OBH-60SE SNY-80W ANW-30NNE FSD {body_tail}"
    )


@pytest.mark.parametrize("path", sorted(FIXTURES.glob("*.tac")), ids=lambda path: path.stem)
def test_each_report_converts_to_valid_iwxxm(path: Path) -> None:
    tac = path.read_text(encoding="utf-8")
    product = {"sigmet": "SIGMET", "airmet": "AIRMET", "taf": "TAF", "vaa": "VAA"}[path.stem.split("_")[0]]
    result = convert(tac, product=product)
    assert result.ok, result.issues
    assert ("translationFailedTAC=" in str(result.xml)) is (path.stem == "sigmet_vor_unknown")
    report = validate(str(result.xml), iwxxm_version="2025-2", profile="annex3", levels=["xsd"])
    assert [issue.message for issue in report.issues if issue.severity == "error"] == []


def test_wst_until_hour_wrap() -> None:
    ir = parse_sigmet(_wst(until="090055Z", body_tail="AREA TS MOV FROM 21055KT. TOPS ABV FL450.="))
    assert (ir["valid_from_day"], ir["valid_from_hour"], ir["valid_to_hour"]) == (8, 22, 0)


def test_wst_hhmm_until_and_tops_to() -> None:
    ir = parse_sigmet(_wst(until="1055Z", body_tail="TOPS TO FL350.="))
    assert (ir["valid_to_day"], ir["valid_to_hour"], ir["valid_to_minute"]) == (9, 10, 55)
    assert (ir["top_fl"], ir["top_qualifier"]) == (350, "TO")
    assert "motion_dir_deg" not in ir


def test_wst_top_abv_blw_and_ahl() -> None:
    abv = parse_sigmet(_wst(until="091055Z", body_tail="TOP ABV FL450.="))
    assert (abv["top_fl"], abv["top_qualifier"]) == (450, "ABV")
    blw = parse_sigmet(_wst(until="091055Z", body_tail="TOP BLW FL180.="))
    assert (blw["top_fl"], blw["top_qualifier"]) == (180, "BLW")
    ahl = parse_sigmet(_wst(until="091055Z", body_tail="TOPS ABV FL450.=", ahl="WSUS32 KKCI 091055\n"))
    assert ahl["ahl_tt"] == "WS"
    assert ahl["convective"] is True


def test_wst_without_a_unit_is_from_kansas_city() -> None:
    assert parse_sigmet(_wst(until="091055Z", body_tail="TOPS TO FL300.=", unit=""))["fir"] == "MKCC"


def test_wst_of_a_live_bulletin_uses_separate_lines_and_coastal_waters() -> None:
    tac = (
        "WSUS31 KKCI 232155\nSIGE\nCONVECTIVE SIGMET 47E\nVALID UNTIL 2355Z\nFL AND CSTL WTRS\n"
        "FROM 60ESE PBI-140SE MIA-50SW EYW-50W EYW-60ESE PBI\n"
        "AREA TS MOV FROM 25010KT. TOPS ABV FL450.\nREF INTL SIGMET FOXTROT SERIES.\n"
        "OUTLOOK VALID 232355-240355\nAREA 1...FROM 70ENE ECG-190ESE ECG\n"
    )
    ir = parse_sigmet(tac)
    assert (ir["convective"], ir["fir"], ir["valid_to_day"]) == (True, "KKCI", 23)
    assert ir["us_only_text"][:2] == ["47E", "FL AND CSTL WTRS"]
    assert convert(tac, product="SIGMET").ok


def test_airmet_with_two_areas() -> None:
    assert len(parse_airmet(_tac("airmet_mod_turb_multi"))["areas"]) == 2
    xml = str(convert(_tac("airmet_mod_turb_multi"), product="AIRMET").xml)
    assert xml.count("<iwxxm:AIRMETEvolvingCondition ") == 2


def test_each_area_of_an_airmet_keeps_its_own_level_and_movement() -> None:
    tac = (
        "YUDD AIRMET 6 VALID 151520/151800 YUSO-\n"
        "YUDD SHANLON FIR MOD TURB OBS S OF N45 AND E OF W10 TOP ABV FL120 MOV E 10KT NC "
        "AND MOD TURB OBS N OF S50 TOP ABV FL140 MOV N 20KT NC="
    )
    xml = str(convert(tac, product="AIRMET").xml)
    areas = xml.split("<iwxxm:AIRMETEvolvingCondition ")[1:]
    assert len(areas) == 2
    for area, (level, direction, speed) in zip(areas, [(120, 90, 10), (140, 0, 20)], strict=True):
        assert f'<aixm:upperLimit uom="FL">{level}</aixm:upperLimit>' in area
        assert f'<iwxxm:directionOfMotion uom="deg">{direction}</iwxxm:directionOfMotion>' in area
        assert f'<iwxxm:speedOfMotion uom="[kn_i]">{speed}</iwxxm:speedOfMotion>' in area


def test_conus_airmet_levels_and_period() -> None:
    ir = parse_airmet(_tac("airmet_zulu_updt_ice"))
    assert (ir["lower_surface"], ir["upper_fl"], ir["inline_frzlvl_lo"]) == ("FRZLVL", 200, 60)
    assert 'lowerLimit uom="FL">60</aixm:lowerLimit>' in str(
        convert(_tac("airmet_zulu_updt_ice"), product="AIRMET").xml
    )
    hawaii = (
        "HNLT WA 091000\nAIRMET TANGO UPDATE 1 FOR TURB VALID UNTIL 091600\n"
        "AIRMET TURB...KAUAI\nMOD TURB BLW 100. CONDS CONT BYD 1600Z."
    )
    assert parse_airmet(hawaii)["phenomenon"] == "MOD_TURB"
    wmo = (
        "WAUS43 KKCI 091445 CHIZ WA 091445 AIRMET ZULU UPDT 1 FOR ICE VALID UNTIL 092100 "
        "AIRMET ICE...MO MOD ICE BTN FRZLVL AND FL180."
    )
    assert parse_airmet(wmo)["mwo"] == "KKCI"
    assert parse_airmet(wmo)["valid_from_hour"] == 14


@pytest.mark.parametrize(
    ("text", "phenomenon"),
    [("TURB", "MOD_TURB"), ("IFR", "SFC_VIS"), ("MTN OBSC", "MT_OBSC"), ("UNKNOWN", "TS")],
)
def test_conus_airmet_series_gives_the_phenomenon(text: str, phenomenon: str) -> None:
    assert _phenomenon_from_conus_for_text(text) == phenomenon


@pytest.mark.parametrize("lead", ["", "AIRMET TURB...HI "])
def test_conus_airmet_lead_is_taken_off(lead: str) -> None:
    assert _strip_conus_airmet_lead(f"{lead}MOD TURB BLW 100") == "MOD TURB BLW 100"


def test_conus_airmet_lead_ends_at_the_area() -> None:
    assert _strip_conus_airmet_lead("AIRMET ICE...NY BOUNDED BY 20N SYR-ALB") == "BOUNDED BY 20N SYR-ALB"


def test_taf_inter_is_a_temporary_change_and_is_reported() -> None:
    changes = parse_taf(_tac("taf_inter"))["change_forecasts"]
    assert [change["change_indicator"] for change in changes] == ["FROM", "TEMPORARY_FLUCTUATIONS"]
    assert changes[1]["tac_change_indicator"] == "INTER"
    result = convert(_tac("taf_inter"), product="TAF")
    assert 'changeIndicator="TEMPORARY_FLUCTUATIONS"' in str(result.xml)
    messages = [issue.message for issue in result.issues if issue.code == "NATIONAL_TAC_PROVENANCE"]
    assert len(messages) == 1
    assert "INTER" in messages[0]


@pytest.mark.parametrize(
    ("name", "tokens"),
    [
        ("taf_taf3", ["TAF3 VALID TL 060600", "INTER"]),
        ("taf_domestic", ["2000FT WIND", "QNH MNM 1015 MAX 1024"]),
        ("taf_domestic_vrb", ["2000FT WIND", "QNH MNM 1010 MAX 1020"]),
        ("taf_domestic_gust", ["2000FT WIND", "QNH MNM 1010 MAX 1020"]),
    ],
)
def test_taf_groups_that_iwxxm_cannot_hold_are_named(name: str, tokens: list[str]) -> None:
    assert parse_taf(_tac(name))["national_remark_tokens"] == tokens
