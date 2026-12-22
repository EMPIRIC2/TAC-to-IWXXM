"""Known airports pass input validation and convert to a complete document. [Corpus: tests]"""

import pytest
from src.services.validation import ValidationService
from src.utilities.conversion import convert_metar_tac_with_metadata


def test_input_validation():
    """A valid METAR passes both TAC layers; one without a station fails."""
    service = ValidationService()

    valid = service.validate_all_layers("METAR KJFK 231751Z 18012KT 10SM FEW040 15/07 A3005")
    assert valid.passed is True, valid.summary
    assert len(valid.results) == 2

    invalid = service.validate_all_layers("231751Z 18012KT 10SM FEW040 15/07 A3005")
    assert invalid.passed is False


@pytest.mark.parametrize(
    ("metar", "icao"),
    [
        ("METAR BGBW 290000Z 11012KT 9999 FEW040 15/07 Q1013", "BGBW"),
        ("METAR USTR 290000Z 22005KT 9999 SCT025 18/12 Q1015", "USTR"),
        ("METAR VTUO 290000Z 22003KT 2000 BR FEW035 25/25 Q1011", "VTUO"),
    ],
)
def test_conversion_with_validation(metar, icao):
    """The document is valid and carries the station code."""
    xml, result = convert_metar_tac_with_metadata(metar)

    assert xml.startswith("<?xml version")
    assert f"<aixm:locationIndicatorICAO>{icao}</aixm:locationIndicatorICAO>" in xml
    assert result.is_valid is True
