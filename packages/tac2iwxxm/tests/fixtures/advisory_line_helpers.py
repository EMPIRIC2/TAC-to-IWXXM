"""Shared helpers for TC-VAL-STRICT-015..018 (VAA and TCA line tests).

[Corpus: tests]
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from iwxxm_validate import validate_iwxxm
from lxml import etree

from tac2iwxxm import ConvertIssue, ConvertResult, convert

REPO_ROOT = Path(__file__).resolve().parents[4]
FIXTURES = Path(__file__).resolve().parent
WMO = REPO_ROOT / "vendor" / "schemas" / "iwxxm-translation" / "Amd79-80-2023"
NS = {
    "iwxxm": "http://icao.int/iwxxm/2025-2",
    "gml": "http://www.opengis.net/gml/3.2",
    "metce": "http://def.wmo.int/metce/2013",
    "aixm": "http://www.aixm.aero/schema/5.1.1",
    "xsi": "http://www.w3.org/2001/XMLSchema-instance",
}
NIL = "http://codes.wmo.int/common/nil/"
CODES = {"VAA_LINE_UNREADABLE", "TCA_LINE_UNREADABLE"}

RING = "SFC/FL150 N5001 E15501 - N5101 E15501 - N5101 E15601 - N5001 E15501"

VAA = """VA ADVISORY
DTG: 20240923/0130Z
VAAC: TOKYO
VOLCANO: BEZYMIANNY 300250
PSN: N5558 E16036
AREA: RUSSIA
SOURCE ELEV: 2882M AMSL
ADVISORY NR: 2024/93
INFO SOURCE: HIMAWARI-9
ERUPTION DETAILS: NIL
OBS VA DTG: 23/0120Z
OBS VA CLD: SFC/FL200 N5600 E16000 - N5700 E16000 - N5700 E16100 - N5600 E16000 MOV E 10KT
FCST VA CLD +6 HR: 23/0720Z NO VA EXP
RMK: NIL
NXT ADVISORY: NO FURTHER ADVISORIES="""

TCA = """TC ADVISORY
DTG: 20040925/1900Z
TCAC: YUFO
TC: GLORIA
ADVISORY NR: 2004/13
OBS PSN: 25/1800Z N2706 W07306
CB: WI 250NM OF TC CENTRE TOP FL500
MOV: NW 20KMH
INTST CHANGE: INTSF
C: 965HPA
MAX WIND: 22MPS
FCST PSN +6 HR: 26/0000Z N2748 W07424
FCST MAX WIND +6 HR: 22MPS
RMK: NIL
NXT MSG: 20040925/2000Z="""


def read_tac(name: str) -> str:
    return (FIXTURES / "advisory_lines" / f"{name}.tac").read_text(encoding="utf-8")


def product_of(tac: str) -> str:
    return "vaa" if "VA ADVISORY" in tac else "tca"


def with_line(tac: str, label: str, line: str) -> str:
    """Replace the one line that starts with ``label``."""
    out, count = re.subn(rf"(?m)^{re.escape(label)}:.*$", lambda _: line, tac)
    assert count == 1, label
    return out


def run_convert(tac: str) -> tuple[ConvertResult, Any]:
    result = convert(tac, product=product_of(tac))
    assert result.ok, result.issues
    assert result.xml
    return result, etree.fromstring(result.xml.encode())


def line_warnings(result: ConvertResult) -> list[ConvertIssue]:
    return [issue for issue in result.issues if issue.code in CODES]


def validation_errors(xml: str) -> list[str]:
    """XSD and Schematron errors."""
    return [issue.message for issue in validate_iwxxm(xml, iwxxm_version="2025-2").issues if issue.severity == "error"]


def xpath_text(root: Any, path: str) -> list[str]:
    return [str(value) for value in root.xpath(path, namespaces=NS)]


FCST_STATUS = "//iwxxm:VolcanicAshForecastConditions/@status"
FCST_TIME = "//iwxxm:forecast//iwxxm:phenomenonTime//gml:timePosition/text()"
FCST_WIND = "//iwxxm:forecast//iwxxm:maximumSurfaceWindSpeed"
OBSERVED = "//iwxxm:VolcanicAshObservedOrEstimatedConditions"
ELEVATION = "//iwxxm:sourceElevationAMSL"
NEXT = "//iwxxm:nextAdvisoryTime"
