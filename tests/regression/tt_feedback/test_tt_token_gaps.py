"""TT feedback token / grammar locks (Workstream F).

[Corpus: domain] [Corpus: product §F15/F23]
"""

from __future__ import annotations

from pathlib import Path

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[3]
GLOSSARY_PATHS = [
    ROOT
    / "packages"
    / "tac-decoding"
    / "src"
    / "tac_decoding"
    / "data"
    / "decode_glossary.yaml",
    ROOT
    / "packages"
    / "tac2iwxxm"
    / "src"
    / "tac2iwxxm"
    / "data"
    / "decode_glossary.yaml",
]
REQUIRED_TOKENS = ("VCSH", "CNL", "MOV", "STNR", "SPECI", "COR", "AUTO")


@pytest.mark.parametrize("path", GLOSSARY_PATHS, ids=lambda p: p.parent.parent.name)
def test_tt_feedback_glossary_tokens_present(path: Path) -> None:
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    tokens = data.get("tokens") or {}
    for token in REQUIRED_TOKENS:
        assert token in tokens, f"{token} missing from {path}"


def test_vcsh_quality_matrix_fixture_exists() -> None:
    fixture = (
        ROOT
        / "tests"
        / "quality_matrices"
        / "testdata"
        / "lint"
        / "metar_speci"
        / "INVALID_WEATHER.yml"
    )
    text = fixture.read_text(encoding="utf-8")
    assert "VCSH" in text
    assert "INVALID_WEATHER" in text


def test_sigmet_cnl_and_movement_catalog_rows() -> None:
    catalog = ROOT / "config" / "rules" / "ISSUE_CATALOG.md"
    text = catalog.read_text(encoding="utf-8")
    for code in (
        "INVALID_SIGMET_CNL",
        "SIGMET_CNL",
        "INVALID_STNR_MOVEMENT",
        "VCSH_PRESENT",
    ):
        assert code in text, code
