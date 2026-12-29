"""A value that is not in its WMO list is kept as typed, with a warning on that value.

[Corpus: product §F15] [Corpus: tests]
"""

from __future__ import annotations

import pytest
from tac_validate import lint
from tac_validate.issue_registry import by_code
from tac_validate.membership import load_membership_sets

AREA = "WI N1200 W06000 - N1200 W05800 - N1000 W05800 - N1000 W06000 - N1200 W06000"
SIGMET = f"TTZP SIGMET 1 VALID 241200/241600 TTPP- TTZP PIARCO FIR SEV TURB FCST {AREA} FL250/370 MOV W 10KT NC="
AIRMET = f"TTZP AIRMET 1 VALID 241200/241600 TTPP- TTZP PIARCO FIR MOD TURB FCST {AREA} FL090/150 MOV W 10KT NC="
SWXA = """SWX ADVISORY
DTG: 20201108/0100Z
SWXC: DONLON
SWX EFFECT: HF COM
ADVISORY NR: 2020/1
OBS SWX: 08/0100Z SEV MNH EQN
FCST SWX +6 HR: 08/0700Z NO SWX EXP
FCST SWX +12 HR: 08/1300Z NO SWX EXP
FCST SWX +18 HR: 08/1900Z NO SWX EXP
FCST SWX +24 HR: 09/0100Z NO SWX EXP
RMK: NIL
NXT ADVISORY: NO FURTHER ADVISORIES="""

TYPED = [
    ("SIGMET", SIGMET, "SEV TURB", "XXX TURB", "XXX TURB"),
    ("SIGMET", SIGMET, "SEV TURB", "MOD TURB", "MOD TURB"),
    ("SIGMET", SIGMET, "SEV TURB", "HVY RAIN", "HVY RAIN"),
    ("SIGMET", SIGMET, "SEV TURB FCST", "SEV TURB EXP", "EXP"),
    ("AIRMET", AIRMET, "MOD TURB", "XXX TURB", "XXX TURB"),
    ("AIRMET", AIRMET, "MOD TURB FCST", "MOD TURB EXP", "EXP"),
    ("AIRMET", AIRMET, "MOD TURB FCST", "SFC VIS 1500M (BR) SEEN AT 1150Z", "SEEN"),
    ("AIRMET", AIRMET, "MOD TURB FCST", "SFC WIND 040/40KT EXP", "EXP"),
    ("AIRMET", AIRMET, "MOD TURB", "ISOL_ZZ", "ISOL_ZZ"),
    ("AIRMET", AIRMET, "MOD TURB", "SFC VIS 1500M (XX)", "XX"),
    ("SWXA", SWXA, "HF COM", "XX COM", "XX COM"),
]


@pytest.mark.parametrize(("product", "base", "old", "new", "value"), TYPED)
def test_typed_value_gives_one_warning_on_that_value(product: str, base: str, old: str, new: str, value: str) -> None:
    """The report has no error, and the mark covers only the typed value."""
    tac = base.replace(old, new, 1)
    report = lint(tac, product=product, profile="annex3")
    marks = [issue for issue in report.issues if issue.code == "VALUE_NOT_LISTED"]
    assert [tac[issue.start : issue.end] for issue in marks] == [value]
    assert [issue.code for issue in report.issues if issue.severity == "error"] == []


@pytest.mark.parametrize(("product", "base"), [("SIGMET", SIGMET), ("AIRMET", AIRMET)])
def test_report_with_no_status_is_still_an_error(product: str, base: str) -> None:
    """A word may be typed there, but the place may not be empty."""
    assert "MISSING_OBS_OR_FCST" in _codes(base.replace(" FCST", ""), product)


def test_cause_without_brackets_is_not_a_status() -> None:
    """Brazil gives the cause of low visibility without brackets."""
    codes = _codes(AIRMET.replace("MOD TURB FCST", "SFC VIS 1000M RA"), "AIRMET")
    assert "MISSING_OBS_OR_FCST" in codes
    assert "VALUE_NOT_LISTED" not in codes


def test_rule_is_a_warning() -> None:
    """The user may go on with a value that the list does not have."""
    assert by_code("VALUE_NOT_LISTED").severity == "warning"


@pytest.mark.parametrize("value", sorted(load_membership_sets()["sigwx_phenomena"] - {"VA", "TC"}))
def test_listed_sigmet_hazard_has_no_mark(value: str) -> None:
    """Each hazard of the WMO list is accepted."""
    hazard = "SEV ICE (FZRA)" if value == "SEV_ICE_FZRA" else value.replace("_", " ")
    assert "VALUE_NOT_LISTED" not in _codes(SIGMET.replace("SEV TURB", hazard), "SIGMET")


@pytest.mark.parametrize("value", sorted(load_membership_sets()["airwx_phenomena"]))
def test_listed_airmet_hazard_has_no_mark(value: str) -> None:
    """Each hazard of the WMO list is accepted, with the figures that some need."""
    figures = {"SFC_WIND": " 040/40KT", "SFC_VIS": " 1500M (BR)", "BKN_CLD": " 120/900M", "OVC_CLD": " 270/900M"}
    hazard = value.replace("_", " ") + figures.get(value, "")
    assert "VALUE_NOT_LISTED" not in _codes(AIRMET.replace("MOD TURB", hazard), "AIRMET")


@pytest.mark.parametrize(
    "hazard",
    [
        "VA ERUPTION MT ASHVAL PSN S1500 E07348 VA CLD",
        "TC GLORIA PSN N1000 W06000 CB",
    ],
)
def test_ash_and_cyclone_warnings_have_no_mark(hazard: str) -> None:
    """The volcano and the cyclone have a name in this place."""
    assert "VALUE_NOT_LISTED" not in _codes(SIGMET.replace("SEV TURB", hazard), "SIGMET")


@pytest.mark.parametrize("product", ["SIGMET", "AIRMET"])
def test_cancelled_report_has_no_mark(product: str) -> None:
    """A cancelled report has no hazard."""
    tac = f"TTZP {product} 2 VALID 241300/241600 TTPP- TTZP PIARCO FIR CNL {product} 1 241200/241600="
    assert "VALUE_NOT_LISTED" not in _codes(tac, product)


def _codes(tac: str, product: str) -> set[str]:
    return {issue.code for issue in lint(tac, product=product, profile="annex3").issues}
