"""Guyana fixed-theme red/green locks (VAL-01, ACC-01..10, TOK-01).

VAL-02 UNKNOWN_ICAO remains soft-warn (warn-not-block; F3 locks API path) — not fail-closed here.

[Corpus: product §F3/F6/F15] [Corpus: tests]
"""

from __future__ import annotations

import pytest
from tac2iwxxm.convert import convert
from tac_validate import lint

_BD = "2026-10-08"

# Acceptance convert greens (Guyana SYCJ / SYGC harvest samples).
_ACC_CASES: list[tuple[str, str, str, set[str]]] = [
    (
        "ACC-01",
        "METAR",
        "METAR SYCJ 081300Z VRB02KT 9999 SCT018 BKN100 31/26 Q1015 NOSIG=",
        set(),
    ),
    (
        "ACC-02",
        "METAR",
        "METAR SYCJ 081600Z 09010KT 360V100 9999 VCSH FEW018CB BKN019 BKN100 33/24 Q1013 NOSIG RMK CB SW-N VCSH W=",
        {"REMARKS_EXCLUDED"},
    ),
    (
        "ACC-03",
        "SPECI",
        "SPECI SYCJ 261029Z VRB02KT 3000 BR FEW014 25/24 Q1012 NOSIG=",
        set(),
    ),
    (
        "ACC-04",
        "SPECI",
        "SPECI SYCJ 251624Z 31002KT 9000 -TSRA FEW015CB BKN016 27/26 Q1013 RESHRA NOSIG RMK CB SW-E=",
        {"REMARKS_EXCLUDED"},
    ),
    (
        "ACC-05",
        "TAF",
        (
            "TAF SYCJ 261700Z 2718/2818 05006KT 9999 BKN022 \n"
            "BECMG 2622/2700 VRB02KT 9999 FEW018\n"
            "TEMPO 2707/2710 00000KT 0700 FG BKN004\n"
            "BECMG 2711/2713 10010KT 9999 FEW019CB SCT021="
        ),
        set(),
    ),
    (
        "ACC-06",
        "SIGMET",
        (
            "SYGC SIGMET A1 VALID 251324/251724 SYCJ -\n"
            "SYGC GEORGETOWN FIR ISOL EMBD TS OBS AT 1320Z WI N0704 W05828 - "
            "N0647 W05802 - N0652 W05720 - N0612 W05716 - N0545 W05800 - "
            "N0620 W05855 - N0704 W05828 TOP FL400 MOV W NC="
        ),
        {"TAC_TEXT_LEFT_OUT"},  # ISOL has no place next to EMBD TS
    ),
    (
        "ACC-07",
        "METAR",
        "METAR SYCJ 050600Z COR 10004KT 9999 FEW014 25/25 Q1011 NOSIG=",
        set(),
    ),
    (
        "ACC-08",
        "METAR",
        "METAR SYCJ 051000Z 00000KT 0700 FG BKN001 23/23 Q1012 NOSIG=",
        set(),
    ),
    (
        "ACC-09",
        "METAR",
        "METAR SYCJ 081300Z VRB02KT 9999 SCT018 BKN100 31/26 Q1015 NOSIG=",
        set(),
    ),
    (
        "ACC-10",
        "METAR",
        "METAR SYCJ 081700Z 36006KT 280V010 9999 FEW018CB BKN022 33/24 Q1012 NOSIG RMK CB SSE-N=",
        {"REMARKS_EXCLUDED"},
    ),
]


def test_val_01_guyana_metar_converts_valid_xml() -> None:
    """VAL-01: clean Guyana METAR converts with IWXXM XML (green)."""
    tac = "METAR SYCJ 081300Z VRB02KT 9999 SCT018 BKN100 31/26 Q1015 NOSIG="
    result = convert(tac, product="METAR", bulletin_date=_BD)
    assert result.ok is True
    assert result.xml is not None
    assert "iwxxm" in result.xml.lower()


@pytest.mark.parametrize(
    ("theme_id", "product", "tac", "allowed_codes"),
    _ACC_CASES,
    ids=[c[0] for c in _ACC_CASES],
)
def test_acc_themes_convert_ok(
    theme_id: str, product: str, tac: str, allowed_codes: set[str]
) -> None:
    """ACC-01..10: Guyana acceptance samples convert; issue codes stay locked."""
    result = convert(tac, product=product, bulletin_date=_BD)
    assert result.ok is True, theme_id
    assert result.xml is not None, theme_id
    got = {issue.code for issue in result.issues}
    assert got <= allowed_codes | {"PARTIAL_DECODE"}, (theme_id, got)
    if theme_id == "ACC-09":
        assert "[kn_i]" in result.xml
    if theme_id == "ACC-02":
        assert "4678/VCSH" in result.xml or "VCSH" in result.xml
    if theme_id == "ACC-10":
        assert "REMARKS_EXCLUDED" in got


def test_tok_01_vcsh_green_zzwx_red() -> None:
    """TOK-01: VCSH is not INVALID_WEATHER; ZZWX still is."""
    vcsh = "METAR SYCJ 081600Z 09010KT 9999 VCSH FEW018CB 33/24 Q1013 NOSIG="
    bad = "METAR SYCJ 081600Z 09010KT 9999 ZZWX FEW018 33/24 Q1013 NOSIG="
    vcsh_codes = {issue.code for issue in lint(vcsh, product="METAR").issues}
    bad_codes = {issue.code for issue in lint(bad, product="METAR").issues}
    assert "INVALID_WEATHER" not in vcsh_codes
    assert "INVALID_WEATHER" in bad_codes
    green = convert(vcsh, product="METAR", bulletin_date=_BD)
    assert green.ok is True
    assert green.xml is not None
    assert "4678/VCSH" in green.xml or "VCSH" in green.xml
