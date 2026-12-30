"""A forecast or validity period that starts tomorrow is not dated a month back.

[Corpus: product §F6] [Corpus: domain]
"""

from __future__ import annotations

import re

import pytest
from tac2iwxxm.slot_builders.labelled_lines import read_time
from tac2iwxxm.unread_text import TacReader

from tac2iwxxm import convert

_SIGMET_BODY = (
    "YUDD SHANLON FIR/UIR SEV TURB FCST WI N5400 E01000 - N5500 E01200 - N5300 E01300 - N5400 E01000 FL250/370 NC="
)
_AIRMET_BODY = (
    "YUDD SHANLON FIR MOD TURB FCST WI N5400 E01000 - N5500 E01200 - N5300 E01300 - N5400 E01000 FL050/100 NC="
)


def _positions(*, product: str, tac: str, bulletin_date: str, profile: str = "annex3") -> list[str]:
    """Return each period edge of the report as ``YYYY-MM-DDTHH``, in document order."""
    result = convert(tac, product=product, bulletin_date=bulletin_date, profile=profile)
    assert result.ok
    assert result.xml is not None
    assert "TRANSLATION_FAILED" not in {issue.code for issue in result.issues}
    return re.findall(r"<gml:(?:begin|end)Position>(\d{4}-\d\d-\d\dT\d\d)", result.xml)


@pytest.mark.parametrize(
    ("bulletin_date", "tac", "expected"),
    [
        pytest.param(
            "2026-12-15",
            "TAF YUDO 151700Z 1600/1706 13005MPS 9000 BKN020 BECMG 1606/1608 SCT015CB=",
            ["2026-12-16T00", "2026-12-17T06", "2026-12-16T06", "2026-12-16T08"],
            id="starts-tomorrow",
        ),
        pytest.param(
            "2026-12-15",
            "TAF YUDO 151100Z 1512/1718 13005MPS 9000 BKN020 TEMPO 1700/1704 4000 BR FM171200 18005MPS CAVOK=",
            ["2026-12-15T12", "2026-12-17T18", "2026-12-17T00", "2026-12-17T04", "2026-12-17T12", "2026-12-17T18"],
            id="change-group-two-days-ahead",
        ),
        pytest.param(
            "2026-11-30",
            "TAF YUDO 301700Z 0100/0206 13005MPS 9000 BKN020 BECMG 0106/0108 SCT015CB=",
            ["2026-12-01T00", "2026-12-02T06", "2026-12-01T06", "2026-12-01T08"],
            id="month-end",
        ),
        pytest.param(
            "2026-12-30",
            "TAF YUDO 301700Z 3100/0106 13005MPS 9000 BKN020 TEMPO 3122/0102 4000 BR=",
            ["2026-12-31T00", "2027-01-01T06", "2026-12-31T22", "2027-01-01T02"],
            id="day-31-after-a-30-day-month",
        ),
        pytest.param(
            "2026-12-31",
            "TAF YUDO 311700Z 0100/0206 13005MPS 9000 BKN020=",
            ["2027-01-01T00", "2027-01-02T06"],
            id="year-end",
        ),
        pytest.param(
            "2028-02-28",
            "TAF YUDO 281700Z 2900/0106 13005MPS 9000 BKN020=",
            ["2028-02-29T00", "2028-03-01T06"],
            id="29-february",
        ),
        pytest.param(
            "2026-12-18",
            "TAF YUDO 151700Z 1600/1706 13005MPS 9000 BKN020=",
            ["2026-12-16T00", "2026-12-17T06"],
            id="pasted-three-days-late",
        ),
        pytest.param(
            "2027-01-02",
            "TAF YUDO 301700Z 3100/0106 13005MPS 9000 BKN020=",
            ["2026-12-31T00", "2027-01-01T06"],
            id="pasted-late-over-year-end",
        ),
    ],
)
def test_taf_periods_follow_the_issue_time(bulletin_date: str, tac: str, expected: list[str]) -> None:
    assert _positions(product="TAF", tac=tac, bulletin_date=bulletin_date) == expected


def test_taf_temperature_times_follow_the_issue_time() -> None:
    result = convert(
        "TAF YUDO 151700Z 1600/1706 13005MPS 9000 BKN020 TX10/1612Z TN02/1703Z=",
        product="TAF",
        bulletin_date="2026-12-15",
    )
    assert result.xml is not None
    assert "2026-12-16T12:00:00Z" in result.xml
    assert "2026-12-17T03:00:00Z" in result.xml


@pytest.mark.parametrize(
    ("product", "body"),
    [("SIGMET", _SIGMET_BODY), ("AIRMET", _AIRMET_BODY)],
)
@pytest.mark.parametrize(
    ("bulletin_date", "valid", "expected"),
    [
        pytest.param("2026-12-15", "160010/160410", ["2026-12-16T00", "2026-12-16T04"], id="starts-tomorrow"),
        pytest.param("2026-11-30", "010010/010410", ["2026-12-01T00", "2026-12-01T04"], id="month-end"),
        pytest.param("2026-12-31", "010010/010410", ["2027-01-01T00", "2027-01-01T04"], id="year-end"),
        pytest.param("2028-02-28", "290010/290410", ["2028-02-29T00", "2028-02-29T04"], id="29-february"),
        pytest.param("2026-12-18", "160010/160410", ["2026-12-16T00", "2026-12-16T04"], id="pasted-late"),
        pytest.param("2026-12-20", "020010/020410", ["2026-12-02T00", "2026-12-02T04"], id="pasted-18-days-late"),
    ],
)
def test_warning_periods_can_start_tomorrow(
    product: str, body: str, bulletin_date: str, valid: str, expected: list[str]
) -> None:
    tac = f"YUDD {product} 2 VALID {valid} YUSO-\n{body}"
    assert _positions(product=product, tac=tac, bulletin_date=bulletin_date) == expected


@pytest.mark.parametrize(("product", "heading"), [("SIGMET", "WSXX31"), ("AIRMET", "WAXX31")])
def test_cancelled_period_can_end_in_the_next_month(product: str, heading: str) -> None:
    tac = (
        f"{heading} YUSO 312200\nYUDD {product} 3 VALID 312200/010200 YUSO-\n"
        f"YUDD SHANLON FIR CNL {product} 2 312200/010200="
    )
    period = ["2026-12-31T22", "2027-01-01T02"]
    assert _positions(product=product, tac=tac, bulletin_date="2026-12-31") == [*period, *period]


def test_heading_dates_the_period_of_a_month_old_report() -> None:
    """The heading says day 16, which is not after the bulletin date only in November."""
    tac = f"WSXX31 YUSO 160005\nYUDD SIGMET 2 VALID 160010/160410 YUSO-\n{_SIGMET_BODY}"
    assert _positions(product="SIGMET", tac=tac, bulletin_date="2026-12-15") == ["2026-11-16T00", "2026-11-16T04"]


@pytest.mark.parametrize(
    ("bulletin_date", "product", "tac", "expected"),
    [
        pytest.param(
            "2026-12-15",
            "SIGMET",
            "MKCC CONVECTIVE SIGMET 11C VALID UNTIL 160055Z NE SD FROM 30NNE FSD-60S OBH-60SE SNY-80W ANW-30NNE FSD "
            "AREA TS MOV FROM 21055KT. TOPS ABV FL450.=",
            {"2026-12-15T22", "2026-12-16T00"},
            id="convective-sigmet",
        ),
        pytest.param(
            "2026-12-15",
            "AIRMET",
            "YUDD AIRMET 5 VALID 161400/162100 YUSO-\nYUDD SHANLON FIR MOD ICE OBS SFC/FL200 STNR NC "
            "OTLK VALID 2100/0300 MOD ICE N OF S40 SFC/FL200 NC=",
            {"2026-12-16T14", "2026-12-16T21", "2026-12-17T03"},
            id="airmet-outlook",
        ),
        pytest.param(
            "2026-12-31",
            "AIRMET",
            "YUDD AIRMET 2 VALID 312000/010200 YUSO-\nYUDD SHANLON FIR MOD ICE OBS SFC/FL120 STNR NC\n"
            "FRZLVL...RANGING FROM 040-120 ACRS AREA\n040 ALG GLD-SLN-30W BDF-50S JOT=",
            {"2026-12-31T20", "2027-01-01T02"},
            id="airmet-freezing-level",
        ),
    ],
)
def test_united_states_periods(bulletin_date: str, product: str, tac: str, expected: set[str]) -> None:
    assert set(_positions(product=product, tac=tac, bulletin_date=bulletin_date, profile="US_FAA_NWS")) == expected


def test_period_start_on_a_day_the_month_does_not_have() -> None:
    result = convert(
        "TAF YUDO 281700Z 2900/3006 13005MPS 9000 BKN020=", product="TAF", bulletin_date="2027-02-28", preview=True
    )
    assert result.ok is False
    assert result.issues[0].message == "Day 29 is not a day in February 2027"


@pytest.mark.parametrize(
    ("product", "tac"),
    [
        (
            "VAA",
            "VA ADVISORY\nDTG: 15/1800Z\nVAAC: TOKYO\nVOLCANO: KARYMSKY 1000-13\nPSN: N5403 E15927\n"
            "ADVISORY NR: 2026/4\nOBS VA DTG: 15/1740Z\nNXT ADVISORY: 16/0000Z\n",
        ),
        (
            "TCA",
            "TC ADVISORY\nDTG: 15/1800Z\nTCAC: YUFO\nTC: GLORIA\nADVISORY NR: 2026/13\n"
            "OBS PSN: 15/1800Z N2706 W07306\nMAX WIND: 22MPS\nNXT MSG: 16 / 0000Z\n",
        ),
        (
            "SWXA",
            "SWX ADVISORY\nDTG: 15/1800Z\nSWXC: DONLON\nSWX EFFECT: HF COM\nADVISORY NR: 2026/1\n"
            "OBS SWX: 15/1800Z MOD HNH HSH E18000 - W18000\nRMK: NIL\nNXT ADVISORY: 16/0000Z\n",
        ),
    ],
)
def test_next_advisory_can_be_tomorrow(product: str, tac: str) -> None:
    result = convert(tac, product=product, bulletin_date="2026-12-15")
    assert result.xml is not None
    assert "2026-12-16T00:00:00Z" in result.xml
    assert "2026-11" not in result.xml


def test_next_advisory_on_a_day_that_does_not_exist_stays_unread() -> None:
    reader = TacReader("45/0000Z")
    assert read_time(reader, issue_iso="2026-12-15T18:00:00Z") is None
    assert reader.unread() == ["45/0000Z"]


def test_observation_time_is_never_tomorrow() -> None:
    result = convert("METAR TNCM 161200Z 14006KT 9999 FEW020 28/24 Q1013=", product="METAR", bulletin_date="2026-12-15")
    assert result.xml is not None
    assert "2026-11-16T12:00:00Z" in result.xml
