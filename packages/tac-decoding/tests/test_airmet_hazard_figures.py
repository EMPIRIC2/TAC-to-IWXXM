"""The figures of the surface wind, visibility and cloud hazards of an AIRMET have words.

[Corpus: product §F9] [Corpus: tests]
"""

from __future__ import annotations

import pytest
from tac_decoding.decode import decode_tac
from tac_validate.membership import load_membership_sets

AIRMET = (
    "TTZP AIRMET 1 VALID 241200/241600 TTPP- TTZP PIARCO FIR {hazard} FCST "
    "WI N1200 W06000 - N1200 W05800 - N1000 W05800 - N1200 W06000 MOV W 10KT NC="
)


@pytest.mark.parametrize(
    ("hazard", "figure", "words"),
    [
        ("SFC WIND 040/40KT", "040/40KT", "From 40° at 40 kt"),
        ("SFC WIND 310/20MPS", "310/20MPS", "From 310° at 20 metres per second"),
        ("SFC VIS 1500M (BR)", "1500M", "Visibility 1500 m"),
        ("SFC VIS 1500M (BR)", "(BR)", "Mist"),
        ("BKN CLD 120/900M", "120/900M", "From 120 to 900 m"),
        ("BKN CLD SFC/3000FT", "SFC/3000FT", "Surface to 3000 ft"),
        ("OVC CLD 270/ABV3000M", "270/ABV3000M", "From 270 to above 3000 m"),
    ],
)
def test_figure_has_words(hazard: str, figure: str, words: str) -> None:
    """No figure is reported as text that was not decoded."""
    result = decode_tac(AIRMET.format(hazard=hazard), product="AIRMET")
    assert {segment.code: segment.explanation for segment in result.segments}[figure] == words
    assert result.residuals == []


@pytest.mark.parametrize("cause", sorted(load_membership_sets()["visibility_causes"]))
def test_each_listed_cause_has_words(cause: str) -> None:
    """The WMO list of causes is decoded in full."""
    result = decode_tac(AIRMET.format(hazard=f"SFC VIS 0800M ({cause})"), product="AIRMET")
    assert result.residuals == []
