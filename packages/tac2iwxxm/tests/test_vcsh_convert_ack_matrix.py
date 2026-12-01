"""Convert / lint matrix for VCSH acknowledgment (body + multi-dir remarks).

Mutation verbs map to profile remarks include/exclude (create emit / update omit).
[Corpus: product §F6] [Corpus: product §F9] [Corpus: tests]
"""

from __future__ import annotations

import pytest
from tac2iwxxm.convert import convert
from tac_validate import lint

_BODY = "METAR TKPK 191600Z 07009KT 9999 VCSH FEW018 31/24 Q1014="
_MULTIDIR = "METAR TGPY 080800Z 11010KT 9999 VCSH FEW017 27/25 Q1014 NOSIG RMK VCSH-NE/E/SE/WNW="
_BAD_WX = "METAR TKPK 191600Z 07009KT 9999 ZZWX FEW018 31/24 Q1014="
# CMO week-1 / week-2 stations that testers flagged for VCSH (T025/T027/T031).
_CMO_VCSH = (
    ("METAR", "METAR TTPP 080700Z 00000KT 9000 VCSH FEW015 27/24 Q1013 NOSIG=", "2026-10-08"),
    ("METAR", "METAR TGPY 072000Z 12014KT 9999 VCSH SCT020 32/25 Q1012 NOSIG=", "2026-10-08"),
    ("METAR", "METAR TBPB 081600Z 10020KT 9999 VCSH SCT012CB SCT016 28/25 Q1015 NOSIG=", "2026-10-08"),
    (
        "SPECI",
        "SPECI TBPB 251705Z 08013G26KT 9999 2000NE SHRA VCSH BKN010CB BKN012 28/26 Q1016 TEMPO TSRA=",
        "2026-10-25",
    ),
)


def test_convert_body_vcsh_emits_present_weather_success() -> None:
    """Create + validation pass: body VCSH becomes IWXXM presentWeather."""
    result = convert(_BODY, product="METAR", bulletin_date="2026-10-19")
    assert result.ok
    assert result.xml is not None
    assert 'presentWeather xlink:href="http://codes.wmo.int/306/4678/VCSH"' in result.xml
    assert not any(issue.code == "PARTIAL_DECODE" for issue in result.issues)


def test_convert_multidir_remark_no_partial_decode() -> None:
    """Read/query + create: multi-dir RMK no longer yields PARTIAL_DECODE."""
    result = convert(_MULTIDIR, product="METAR", bulletin_date="2026-10-08")
    assert result.xml is not None
    assert 'presentWeather xlink:href="http://codes.wmo.int/306/4678/VCSH"' in result.xml
    assert not any(issue.code == "PARTIAL_DECODE" for issue in result.issues)
    # annex3 default still excludes remarks from international XML
    assert any(issue.code == "REMARKS_EXCLUDED" for issue in result.issues)


def test_convert_remarks_include_mutation_keeps_ok() -> None:
    """Update + validation pass: national remarks toggle still converts."""
    result = convert(
        _MULTIDIR,
        product="METAR",
        bulletin_date="2026-10-08",
        profile="US_FAA_NWS",
        include_national_remarks=True,
    )
    assert result.xml is not None
    assert not any(issue.code == "PARTIAL_DECODE" for issue in result.issues)


def test_convert_remarks_exclude_mutation() -> None:
    """Update omit: remarks excluded path remains allowed."""
    result = convert(
        _MULTIDIR,
        product="METAR",
        bulletin_date="2026-10-08",
        profile="annex3",
        include_national_remarks=False,
    )
    assert result.xml is not None
    assert any(issue.code == "REMARKS_EXCLUDED" for issue in result.issues)


def test_lint_vcsh_validation_pass() -> None:
    """V+: VCSH is not INVALID_WEATHER."""
    report = lint(_BODY, product="METAR")
    codes = {issue.code for issue in report.issues}
    assert "INVALID_WEATHER" not in codes


def test_lint_invalid_weather_validation_fail() -> None:
    """Create + validation fail: unknown weather is rejected."""
    report = lint(_BAD_WX, product="METAR")
    codes = {issue.code for issue in report.issues}
    assert "INVALID_WEATHER" in codes


def test_lint_multidir_remark_not_invalid_weather() -> None:
    """V+: multi-dir VCSH remark does not invent INVALID_WEATHER."""
    report = lint(_MULTIDIR, product="METAR")
    codes = {issue.code for issue in report.issues}
    assert "INVALID_WEATHER" not in codes


@pytest.mark.parametrize(("product", "tac", "bulletin_date"), _CMO_VCSH)
def test_cmo_station_vcsh_convert_emits_present_weather(product: str, tac: str, bulletin_date: str) -> None:
    """S x V+: TTPP/TGPY/TBPB VCSH converts to 4678 presentWeather (CMO T025+)."""
    result = convert(tac, product=product, bulletin_date=bulletin_date)
    assert result.ok
    assert result.xml is not None
    assert 'presentWeather xlink:href="http://codes.wmo.int/306/4678/VCSH"' in result.xml
    assert not any(issue.code == "PARTIAL_DECODE" for issue in result.issues)
    assert not any(issue.code == "INVALID_WEATHER" for issue in result.issues)


@pytest.mark.parametrize(("product", "tac", "bulletin_date"), _CMO_VCSH)
def test_cmo_station_vcsh_iwxxm_validate_success_path(product: str, tac: str, bulletin_date: str) -> None:
    """V+: converted VCSH IWXXM validates under annex3 / 2025-2 (non-blocking skips ok)."""
    from iwxxm_validate import validate

    result = convert(tac, product=product, bulletin_date=bulletin_date)
    assert result.xml is not None
    report = validate(result.xml, iwxxm_version="2025-2", profile="annex3")
    assert report.ok
    blocking = [
        i for i in report.issues if getattr(i, "code", None) not in {"SCHEMA_IMPORT_WARNING", "SCHEMATRON_SKIPPED"}
    ]
    assert blocking == []
