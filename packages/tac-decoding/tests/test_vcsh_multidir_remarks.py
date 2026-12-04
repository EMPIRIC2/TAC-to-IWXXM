"""VCSH multi-direction remarks + glossary acknowledgment matrix.

Covers Caribbean TGPY compound forms that previously stayed as residuals.
[Corpus: product §F9] [Corpus: tests]
"""

from __future__ import annotations

import pytest
from tac_decoding import decode_tac
from tac_decoding.glossary import load_glossary
from tac_decoding.remark_plain import explain_remark_plain

# Caribbean-shaped compound remarks (hyphen-glued VCSH-…).
_MULTIDIR_CASES: list[tuple[str, str]] = [
    ("VCSH-NE/E/SE/WNW", "Showers in the vicinity, Northeast, East, Southeast, West-northwest"),
    ("VCSH-SE/NW", "Showers in the vicinity, Southeast, Northwest"),
    ("VCSH-S/W/NW", "Showers in the vicinity, South, West, Northwest"),
    ("VCSH-SE/W-NW", "Showers in the vicinity, Southeast, West to Northwest"),
    ("VCSH-NE/SW", "Showers in the vicinity, Northeast, Southwest"),
    ("VCSH-NNE/NE/S", "Showers in the vicinity, North-northeast, Northeast, South"),
    ("VCSH-NNE", "Showers in the vicinity, North-northeast"),
    ("VCSH-W-NW", "Showers in the vicinity, West to Northwest"),
    ("VCSH-NE/E/SE", "Showers in the vicinity, Northeast, East, Southeast"),
]


@pytest.mark.parametrize(("token", "expected"), _MULTIDIR_CASES)
def test_explain_remark_plain_multidir_success(token: str, expected: str) -> None:
    """S x V+: known multi-dir / range / 16-pt VCSH remarks explain cleanly."""
    assert explain_remark_plain(token) == expected


@pytest.mark.parametrize(
    "token",
    [
        "VCSH-FOO",
        "VCSH-NE/FOO",
        "VCSH-/",
        "+VCSH",
        "VCSHX",
    ],
)
def test_explain_remark_plain_multidir_validation_failure(token: str) -> None:
    """V-: unknown / malformed VCSH remark shapes are not invented."""
    assert explain_remark_plain(token) is None


@pytest.mark.parametrize(("token", "expected"), _MULTIDIR_CASES)
def test_decode_tac_multidir_vcsh_not_residual(token: str, expected: str) -> None:
    """Read/query happy path: full METAR decode acknowledges multi-dir VCSH."""
    tac = f"METAR TGPY 080800Z 11010KT 9999 VCSH FEW017 27/25 Q1014 NOSIG RMK {token}="
    result = decode_tac(tac, product="METAR")
    explanations = {segment.code: segment.explanation for segment in result.segments}
    assert explanations["VCSH"] == "Showers in the vicinity"
    assert explanations[token] == expected
    assert token not in [residual.text for residual in result.residuals]
    assert "Showers in the vicinity" in result.summary
    assert "Not decoded:" not in result.summary or token not in result.summary


def test_decode_tac_body_vcsh_summary_acknowledges_showers() -> None:
    """S: body VCSH alone appears in plain-language summary (operator ack)."""
    tac = "METAR TKPK 191600Z 07009KT 9999 VCSH FEW018 31/24 Q1014="
    result = decode_tac(tac, product="METAR")
    assert "Showers in the vicinity" in result.summary
    assert all(residual.text != "VCSH" for residual in result.residuals)


def test_code_name_glossary_includes_vcsh_family() -> None:
    """S x V+: Code names dictionary lists VCSH / VCTS for operator lookup."""
    glossary = load_glossary()
    assert "vicinity" in glossary["VCSH"].lower()
    assert "shower" in glossary["VCSH"].lower()
    assert "vicinity" in glossary["VCTS"].lower()
    assert "thunderstorm" in glossary["VCTS"].lower()


def test_code_name_glossary_includes_ahl_and_quarantine_tokens() -> None:
    """SA/SP AHL + UNKNOWN_ICAO / INVALID_AHL / TRANSLATION_FAILED stay in glossary."""
    glossary = load_glossary()
    assert "metar" in glossary["SA"].lower()
    assert "speci" in glossary["SP"].lower()
    assert "icao" in glossary["UNKNOWN_ICAO"].lower()
    assert "heading" in glossary["INVALID_AHL"].lower()
    assert "quarantine" in glossary["TRANSLATION_FAILED"].lower()


def test_invalid_multidir_remains_residual_failure_mode() -> None:
    """F: unknown VCSH-* remark stays residual (partial decode cue)."""
    tac = "METAR TGPY 080800Z 11010KT 9999 FEW017 27/25 Q1014 NOSIG RMK VCSH-FOO="
    result = decode_tac(tac, product="METAR")
    assert "VCSH-FOO" in [residual.text for residual in result.residuals]
    assert "Not decoded: VCSH-FOO" in result.summary
