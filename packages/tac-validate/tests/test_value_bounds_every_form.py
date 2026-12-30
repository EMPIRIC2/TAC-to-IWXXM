"""Value rules on each form that a field can take, at a month end, and on long text.

[Corpus: product §F15] [Corpus: tests]
"""

from __future__ import annotations

import time

import pytest
from tac_validate.value_bounds import check_value_bounds

AREA = "WI N1200 W06000 - N1400 W05800 - N1200 W05600 - N1000 W05800 - N1200 W06000"
SIGMET = "TTZP SIGMET {number} VALID {valid} TTPP- TTZP PIARCO FIR SEV TURB OBS " + AREA + " FL250/370 {move} NC="
AIRMET = "TTZP AIRMET 1 VALID 241200/241600 TTPP- TTZP PIARCO FIR SFC WIND {wind} OBS " + AREA + " STNR NC="
TAF = "TAF EGLL {issue} {period} 24010KT 9999 BKN020 {change} 20012KT="


def _found(tac: str, product: str) -> list[tuple[str, str]]:
    """Return the code and the marked text of each finding."""
    return [(item.code, tac[item.start or 0 : item.end or 0]) for item in check_value_bounds(tac, product)]


@pytest.mark.parametrize(
    ("issue", "period", "change"),
    [
        ("311100Z", "3112/0118", "BECMG 3124/0102"),
        ("311100Z", "3112/0118", "TEMPO 3124/0106"),
        ("302300Z", "3024/0124", "BECMG 0102/0104"),
        ("312300Z", "3124/0124", "BECMG 0102/0104"),
        ("282300Z", "2824/0124", "BECMG 0102/0104"),
        ("312300Z", "3124/0206", "FM010300"),
    ],
)
def test_midnight_at_a_month_end_is_a_valid_time(issue: str, period: str, change: str) -> None:
    """Hour 24 of the last day is hour 0 of the first day of the next month."""
    assert _found(TAF.format(issue=issue, period=period, change=change), "TAF") == []


def test_warning_from_midnight_at_a_month_end_is_valid() -> None:
    """The same time in the validity of a SIGMET."""
    tac = SIGMET.format(number="2", valid="312400/010400", move="MOV W 10KT")
    assert _found(tac, "SIGMET") == []


@pytest.mark.parametrize(
    ("trend", "code", "value"),
    [
        ("BECMG FM2560 24010KT", "TIME_IMPOSSIBLE", "FM2560"),
        ("TEMPO AT1375 24010KT", "TIME_IMPOSSIBLE", "AT1375"),
        ("BECMG TL2430 24010KT", "TIME_IMPOSSIBLE", "TL2430"),
    ],
)
def test_time_of_a_trend_is_checked(trend: str, code: str, value: str) -> None:
    """A trend gives only hours and minutes."""
    tac = f"METAR TTPP 241200Z 10012KT 9999 FEW018 29/24 Q1013 {trend}="
    assert _found(tac, "METAR") == [(code, value)]
    good = tac.replace(value, f"{value[:2]}2400")
    assert _found(good, "METAR") == []


def test_time_of_a_forecast_temperature_is_checked() -> None:
    """The day and hour after the temperature."""
    tac = "TAF TTPP 241130Z 2412/2512 10012KT 9999 FEW018 TX25/2430Z TN20/2506Z="
    assert _found(tac, "TAF") == [("TIME_IMPOSSIBLE", "TX25/2430Z")]
    assert _found(tac.replace("2430Z", "2424Z"), "TAF") == []


@pytest.mark.parametrize(
    ("wind", "findings"),
    [
        ("400/40KT", [("WIND_DIRECTION_IMPOSSIBLE", "400/40KT")]),
        ("270/300KT", [("WIND_SPEED_IMPOSSIBLE", "270/300KT")]),
        ("270/130MPS", [("WIND_SPEED_IMPOSSIBLE", "270/130MPS")]),
        ("270/110KT", [("WIND_SPEED_UNUSUAL", "270/110KT")]),
        ("360/40KT", []),
        ("270/99KT", []),
    ],
)
def test_surface_wind_of_an_airmet_is_checked(wind: str, findings: list[tuple[str, str]]) -> None:
    """The figure of the hazard has the limits of a wind."""
    assert _found(AIRMET.format(wind=wind), "AIRMET") == findings


@pytest.mark.parametrize("label", ["FCST MAX WIND +6HR", "FCST MAX WIND +6 HR", "FCST MAX WIND +12HR"])
def test_forecast_cyclone_wind_is_checked_with_any_spacing(label: str) -> None:
    """Some centres write the hour without a space."""
    tac = f"TC ADVISORY\nDTG: 20260322/0000Z\nTCAC: DARWIN\n{label}:  300KT\nNXT MSG: NO MSG EXP="
    assert _found(tac, "TCA") == [("WIND_SPEED_IMPOSSIBLE", "300KT")]


@pytest.mark.parametrize("number", ["N99", "S95", "E181"])
def test_sequence_number_is_not_a_position(number: str) -> None:
    """A letter and digits after the word SIGMET are its number."""
    tac = SIGMET.format(number=number, valid="241200/241600", move="MOV W 10KT")
    assert _found(tac, "SIGMET") == []


@pytest.mark.parametrize("move", ["MOV W 10-15KT", "MOV NE 5MPS", "MOV W 10 KT"])
def test_speed_in_another_form_is_not_a_missing_speed(move: str) -> None:
    """The converter tells what it cannot read; the speed is there."""
    tac = SIGMET.format(number="2", valid="241200/241600", move=move)
    assert _found(tac, "SIGMET") == []


def test_long_line_is_checked_in_time() -> None:
    """The time grows with the length of the text, not with its square."""
    text = "VA ADVISORY\nDTG: 20240923/0130Z\n" + "NXT ADVISORY: " * 5000
    start = time.process_time()
    check_value_bounds(text, "VAA")
    assert time.process_time() - start < 2
