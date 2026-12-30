"""Valid period and issuing centre in the placeholder report of a failed conversion.

[Corpus: product §F6] [Corpus: domain] [Corpus: tests]
"""

from __future__ import annotations

from xml.etree import ElementTree

import pytest
from tac2iwxxm.convert.failed_report import valid_period_xml
from tac2iwxxm.time_anchor import pop_bulletin_anchor, push_bulletin_anchor

from tac2iwxxm import convert

_GML = "{http://www.opengis.net/gml/3.2}"
_AIXM = "{http://www.aixm.aero/schema/5.1.1}"
_IWXXM = "{http://icao.int/iwxxm/2025-2}"
_NIL = "http://codes.wmo.int/common/nil/missing"


def _failed_report(tac: str, *, product: str, bulletin_date: str | None = None) -> ElementTree.Element:
    """Convert TAC marked INVALID and return the root of its placeholder report."""
    result = convert(tac=tac, product=product, iwxxm_version="2025-2", bulletin_date=bulletin_date)
    assert [issue.code for issue in result.issues] == ["TRANSLATION_FAILED"]
    return ElementTree.fromstring(result.xml or "")


@pytest.mark.parametrize(
    ("bulletin_date", "group", "begin", "end"),
    [
        ("2026-12-15", "160010/160410", "2026-12-16T00:10:00Z", "2026-12-16T04:10:00Z"),
        ("2026-12-01", "302200/010200", "2026-11-30T22:00:00Z", "2026-12-01T02:00:00Z"),
        ("2026-12-31", "312200/010200", "2026-12-31T22:00:00Z", "2027-01-01T02:00:00Z"),
        ("2026-12-16", "302200/010200", "2026-12-30T22:00:00Z", "2027-01-01T02:00:00Z"),
        ("2026-12-31", "010000/010400", "2027-01-01T00:00:00Z", "2027-01-01T04:00:00Z"),
        ("2026-12-15", "390000/390400", None, None),
        ("2026-12-15", "160000/140400", None, None),
    ],
)
def test_valid_period_is_the_one_nearest_the_bulletin(
    bulletin_date: str, group: str, begin: str | None, end: str | None
) -> None:
    """A TAC gives only days, so the closest dates are used. Impossible periods are nil."""
    tac = f"YUDD SIGMET 2 VALID {group} YUSO- INVALID"
    root = _failed_report(tac, product="SIGMET", bulletin_date=bulletin_date)

    assert root.findtext(f".//{_GML}beginPosition") == begin
    assert root.findtext(f".//{_GML}endPosition") == end
    period = root.find(f"{_IWXXM}validPeriod")
    assert period is not None
    assert period.get("nilReason") == (None if begin else _NIL)


@pytest.mark.parametrize("bulletin_date", [None, "2026-12"])
def test_valid_period_without_a_full_bulletin_date_is_nearest_the_conversion(bulletin_date: str | None) -> None:
    """The day and month of the conversion are used when the caller gives none."""
    token = push_bulletin_anchor(bulletin_date)
    try:
        xml = valid_period_xml(tac="TAF YUDO 302100Z 3022/0102 INVALID", now="2026-12-30T21:00:00Z")
    finally:
        pop_bulletin_anchor(token)

    assert "2026-12-30T22:00:00Z" in xml
    assert "2027-01-01T02:00:00Z" in xml


@pytest.mark.parametrize(
    ("product", "tac", "element", "name"),
    [
        ("VAA", "VA ADVISORY\nVAAC: BUENOS AIRES\nINVALID", "issuingVolcanicAshAdvisoryCentre", "BUENOS AIRES"),
        ("VAA", "VA ADVISORY\r\nVAAC: BUENOS AIRES\r\nINVALID", "issuingVolcanicAshAdvisoryCentre", "BUENOS AIRES"),
        ("VAA", "VA ADVISORY\nVAAC:\nVOLCANO: KARYMSKY\nINVALID", "issuingVolcanicAshAdvisoryCentre", None),
        ("TCA", "TC ADVISORY\nTCAC: NEW DELHI\nINVALID", "issuingTropicalCycloneAdvisoryCentre", "NEW DELHI"),
        ("SWXA", "SWX ADVISORY\nSWXC: New Delhi\nINVALID", "issuingSpaceWeatherCentre", "NEW DELHI"),
        ("SWXA", "SWX ADVISORY\nSWXC: A&B <C>\nINVALID", "issuingSpaceWeatherCentre", "A&B <C>"),
    ],
)
def test_issuing_centre_is_the_whole_value_of_its_line(product: str, tac: str, element: str, name: str | None) -> None:
    """The name is complete and in capitals, as AIXM requires, and a line with no value gives the nil element."""
    centre = _failed_report(tac, product=product).find(f"{_IWXXM}{element}")

    assert centre is not None
    assert centre.findtext(f".//{_AIXM}name") == name
    assert centre.get("nilReason") == (None if name else _NIL)
