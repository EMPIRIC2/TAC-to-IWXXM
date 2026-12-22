"""Real METARs from three world regions convert to valid IWXXM in both versions.

The reports were fetched from aviationweather.gov and are committed under
``data/_test-data/generated-tests``, so the suite needs no network. [Corpus: tests]
"""

import json

import pytest
from _integration_helpers import GENERATED_SAMPLES
from src.utilities.conversion import convert_metar_tac_with_metadata


def _load_reports() -> dict[str, dict]:
    """Return committed cases keyed by report text."""
    reports: dict[str, dict] = {}
    for path in sorted(GENERATED_SAMPLES.glob("*.json")):
        for case in json.loads(path.read_text(encoding="utf-8")).get("test_cases", []):
            reports[case["raw_metar"]] = case
    return reports


REPORTS = _load_reports()

# Product bug, same as NIL_UNIT_FALSE_POSITIVE in test_metar_pairs_comprehensive.py: no
# pressure group gives a nil qnh, which the 2025-2 Schematron run rejects. Empty this
# set when the bug is fixed; the exact comparison below then enforces it.
KNOWN_INVALID = {"2023-1": [], "2025-2": ["METAR HKNK 161700Z 00000KT 9999 -RA BKN017 18/10"]}


def test_sample_covers_regions_and_phenomena():
    """The sample keeps its spread; losing the files must fail, not skip."""
    assert len(REPORTS) >= 350
    assert {"europe", "africa", "middle_east"} <= {case["region"] for case in REPORTS.values()}
    seen = {code for case in REPORTS.values() for code in (*case["weather_phenomena"], *case["cloud_types"])}
    assert {"RA", "SN", "TS", "FG", "BR", "CB", "TCU"} <= seen


@pytest.mark.parametrize("version", ["2023-1", "2025-2"])
def test_reports_convert_to_valid_iwxxm(version):
    """Every report, apart from the listed bug, gives a schema-valid document for its own station."""
    problems = []
    for tac, case in REPORTS.items():
        xml, result = convert_metar_tac_with_metadata(tac, iwxxm_version=version)
        station = f"<aixm:locationIndicatorICAO>{case['station_id']}</aixm:locationIndicatorICAO>"
        if not result.is_valid or station not in xml or f"http://icao.int/iwxxm/{version}" not in xml:
            problems.append(tac)
    assert problems == KNOWN_INVALID[version]
