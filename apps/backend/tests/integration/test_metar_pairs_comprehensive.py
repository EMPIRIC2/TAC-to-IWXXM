"""The 34 vendored WMO translation METAR/SPECI reports convert to valid IWXXM.

Source: ``vendor/schemas/iwxxm-translation/Amd79-80-2023/metar``. Byte equality with
the reference XML is out of scope; ``packages/tac2iwxxm/tests/test_tc_ev023_005_informative_suite.py``
tracks that set as informative. [Corpus: tests]
"""

import re
from pathlib import Path

import pytest
from src.schemas.iwxxm_validation import get_namespace_version
from src.utilities.conversion import convert_metar_tac_with_metadata

DATA_DIR = Path(__file__).resolve().parents[4] / "vendor" / "schemas" / "iwxxm-translation" / "Amd79-80-2023" / "metar"
TAC_FILES = sorted(DATA_DIR.glob("*.tac"))


def _root_name(xml: str) -> str:
    return re.search(r"<(?:\w+:)?(METAR|SPECI)\b", xml).group(1)


def test_metar_pairs_discovered():
    """The vendored set is complete: every report has reference XML."""
    assert len(TAC_FILES) == 34
    assert all(path.with_suffix(".xml").is_file() for path in TAC_FILES)


@pytest.mark.parametrize("version", ["2023-1", "2025-2"])
@pytest.mark.parametrize("tac_path", TAC_FILES, ids=lambda path: path.stem)
def test_vendored_report_converts_to_valid_iwxxm(tac_path: Path, version: str):
    """The document is valid, in the requested version, with the reference root element."""
    tac = tac_path.read_text(encoding="utf-8").strip().removesuffix("=") + "="

    xml, result = convert_metar_tac_with_metadata(tac, iwxxm_version=version)

    reference = tac_path.with_suffix(".xml").read_text(encoding="utf-8")
    assert _root_name(xml) == _root_name(reference)
    assert get_namespace_version(xml) == version
    assert result.is_valid, [issue.message for issue in result.all_issues if issue.level.value == "error"]
