"""``TOP ABV`` and ``TOP BLW`` of the CB line of a tropical cyclone advisory.

ICAO Annex 3, Appendix 2, Table A2-2 allows both words. [Corpus: product §F27] [Corpus: tests]
"""

from __future__ import annotations

from pathlib import Path

import pytest

from tac2iwxxm import convert

TCA = (Path(__file__).parent / "fixtures" / "advisory_lines" / "tca_darwin_narelle.tac").read_text(encoding="utf-8")


@pytest.mark.parametrize(
    ("side", "limit"),
    [("ABV ", "maximumLimit"), ("BLW ", "minimumLimit"), ("", None)],
)
def test_side_of_the_cloud_top_is_written(side: str, limit: str | None) -> None:
    """The level stays the upper limit; the open side is unknown, as in a SIGMET."""
    result = convert(TCA.replace("TOP FL600", f"TOP {side}FL600"), product="TCA", iwxxm_version="2025-2")
    xml = result.xml or ""
    assert [issue.code for issue in result.issues if issue.severity == "error"] == []
    assert '<aixm:upperLimit uom="FL">600</aixm:upperLimit>' in xml
    for name in ("maximumLimit", "minimumLimit"):
        assert (f'<aixm:{name} xsi:nil="true" nilReason="unknown"/>' in xml) is (name == limit)
