"""Test and exercise markers written as permissible-usage attributes.

[Corpus: product §F6] [Corpus: tests]
"""

from __future__ import annotations

from xml.etree import ElementTree

import pytest

from tac2iwxxm import convert

_DRILL = """SWX ADVISORY
STATUS: TEST
DTG: 20201108/0100Z
SWXC: DONLON
SWX EFFECT: HF COM
ADVISORY NR: 2020/1
OBS SWX: 08/0100Z NO SWX EXP
RMK: {remark}
NXT ADVISORY: NO FURTHER ADVISORIES
"""


@pytest.mark.parametrize("remark", ['DRILL "ALPHA" ONLY', "A & B < C"])
def test_special_characters_in_the_remark_keep_the_xml_well_formed(remark: str) -> None:
    """The remark becomes an attribute value, so quotes, ampersands and angle brackets are escaped."""
    result = convert(tac=_DRILL.format(remark=remark), product="SWXA")

    assert result.ok, result.issues
    root = ElementTree.fromstring(result.xml or "")
    assert root.get("permissibleUsageSupplementary") == remark


def test_marker_in_lower_case_counts() -> None:
    """A test report is never published as operational because of its letter case."""
    result = convert(tac=_DRILL.format(remark="NIL").replace("TEST", "test"), product="SWXA")

    assert ElementTree.fromstring(result.xml or "").get("permissibleUsage") == "NON-OPERATIONAL"
