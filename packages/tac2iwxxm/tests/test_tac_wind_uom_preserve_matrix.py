"""TAC wind UOM preservation matrix (TC-F6-045 / Caribbean VRB03KT).

Locks that KT / MPS from TAC stay in IWXXM with the same numeric value so
low knot speeds (1-4 kt) are not collapsed to 0 m/s by unit conversion.
Combinatorial evolve-auto dimensions: success, mutation (create / update /
delete), failure, validation+/-. [Corpus: product §F6] [Corpus: product §F34]
[Corpus: domain] [Corpus: tests]
"""

from __future__ import annotations

import re

import pytest
from tac2iwxxm.profiles.annex3._part01 import _surface_wind_inner
from tac2iwxxm.profiles.annex3_emit.taf import _taf_wind_block
from tac_validate import lint

from tac2iwxxm import convert

_SPEED = re.compile(r'<iwxxm:meanWindSpeed uom="(?P<uom>[^"]+)">(?P<spd>[^<]+)</iwxxm:meanWindSpeed>')
_GUST = re.compile(r'<iwxxm:windGustSpeed uom="(?P<uom>[^"]+)">(?P<spd>[^<]+)</iwxxm:windGustSpeed>')
_MOTION = re.compile(r'<iwxxm:speedOfMotion uom="(?P<uom>[^"]+)">(?P<spd>[^<]+)</iwxxm:speedOfMotion>')

# Speeds that round to 0 m/s under naive int(kt * 0.514444).
_LOW_KT = ("01", "02", "03", "04")

_METAR_KT = {spd: f"METAR TNCM 081200Z VRB{spd}KT 9999 FEW020 28/24 Q1013=" for spd in _LOW_KT}
_SPECI_KT = {spd: f"SPECI TNCM 081230Z VRB{spd}KT 9999 FEW020 28/24 Q1013=" for spd in _LOW_KT}
_TAF_KT = {spd: f"TAF TNCM 081200Z 0812/0912 VRB{spd}KT 9999 FEW020=" for spd in _LOW_KT}
_METAR_MPS = "METAR TNCM 081200Z VRB03MPS 9999 FEW020 28/24 Q1013="
_TAF_MPS = "TAF TNCM 081200Z 0812/0912 VRB03MPS 9999 FEW020="
_METAR_GUST_KT = "METAR TNCM 081200Z 18012G22KT 9999 FEW020 28/24 Q1013="
_SPECI_GUST_MPS = "SPECI TNCM 081230Z 18005G12MPS 9999 FEW020 28/24 Q1013="
_TAF_TEMPO_UPDATE = "TAF TNCM 081200Z 0812/0912 18012KT 9999 FEW020 TEMPO 0814/0818 VRB03KT 5000="
_TAF_FM_UPDATE = "TAF TNCM 081200Z 0812/0912 18012KT 9999 FEW020 FM081800 VRB02KT 9999 FEW018="
_SIGMET_MOV_KT = (
    "SIGMET 1 VALID 251200/251600 TTPP- "
    "TTZP PIARCO FIR EMBD TS OBS AT 1200Z WI N1800 W05406 - N1800 W05039 - "
    "N1031 W05542 - N1316 W05936 - N1800 W05406 TOP FL380 MOV E 25KT NC="
)
_MALFORMED = "METAR MZBZ 240000Z 1100(3)KT 9999 FEW021 29/25 A2984 Q1010 NOSIG="
_TYPO_WIND = "METAR TKPK 232100Z VBR02KT 9999 FEW014CB 29/25 Q1013="
_MISSING_WIND = "METAR TNCM 081200Z 9999 FEW020 28/24 Q1013="


def _speeds(xml: str) -> list[tuple[str, str]]:
    return [(m.group("uom"), m.group("spd")) for m in _SPEED.finditer(xml)]


def _gusts(xml: str) -> list[tuple[str, str]]:
    return [(m.group("uom"), m.group("spd")) for m in _GUST.finditer(xml)]


def _assert_first_speed(xml: str, *, uom: str, spd: str) -> None:
    found = _speeds(xml)
    assert found, f"no meanWindSpeed in {xml[:200]}"
    assert found[0] == (uom, spd)
    if uom == "[kn_i]":
        assert not any(u == "m/s" and s == "0" for u, s in found)


# --- Success x validation pass (S x V+) -------------------------------------------------


@pytest.mark.parametrize("spd", _LOW_KT)
@pytest.mark.parametrize(
    ("product", "tacs"),
    [
        ("METAR", _METAR_KT),
        ("SPECI", _SPECI_KT),
        ("TAF", _TAF_KT),
    ],
    ids=["METAR", "SPECI", "TAF"],
)
def test_s_vplus_low_kt_vrb_keeps_exact_knots(product: str, tacs: dict[str, str], spd: str) -> None:
    """S x V+: VRB0NKT emits N [kn_i], never 0 m/s (TC-F6-045)."""
    result = convert(tacs[spd], product=product, bulletin_date="2026-10-08")
    assert result.ok is True
    assert result.xml is not None
    _assert_first_speed(result.xml, uom="[kn_i]", spd=str(int(spd)))
    lint_codes = {issue.code for issue in lint(tacs[spd], product=product).issues}
    assert "INVALID_WIND" not in lint_codes


@pytest.mark.parametrize(
    ("product", "tac", "spd"),
    [
        ("METAR", _METAR_MPS, "3.0"),
        ("TAF", _TAF_MPS, "3.0"),
    ],
)
def test_s_vplus_mps_keeps_metres_per_second(product: str, tac: str, spd: str) -> None:
    """S x V+: TAC MPS stays m/s with the TAC numeric value."""
    result = convert(tac, product=product, bulletin_date="2026-10-08")
    assert result.ok is True
    assert result.xml is not None
    _assert_first_speed(result.xml, uom="m/s", spd=spd)
    wind_block = result.xml.split("surfaceWind", 1)[-1].split("/surfaceWind", 1)[0]
    assert "[kn_i]" not in wind_block


def test_s_vplus_metar_gust_knots_and_speci_gust_mps() -> None:
    """S x V+: gust UOM follows the TAC wind group unit."""
    kt = convert(_METAR_GUST_KT, product="METAR", bulletin_date="2026-10-08")
    assert kt.ok is True
    assert kt.xml is not None
    assert _speeds(kt.xml)[0] == ("[kn_i]", "12")
    assert _gusts(kt.xml)[0] == ("[kn_i]", "22")

    mps = convert(_SPECI_GUST_MPS, product="SPECI", bulletin_date="2026-10-08")
    assert mps.ok is True
    assert mps.xml is not None
    assert _speeds(mps.xml)[0] == ("m/s", "5.0")
    assert _gusts(mps.xml)[0] == ("m/s", "12")


def test_s_vplus_sigmet_motion_keeps_knots() -> None:
    """S x V+: SIGMET MOV ...KT keeps [kn_i] speedOfMotion (no surface wind)."""
    result = convert(_SIGMET_MOV_KT, product="SIGMET", bulletin_date="2026-10-25")
    assert result.ok is True
    assert result.xml is not None
    motions = [(m.group("uom"), m.group("spd")) for m in _MOTION.finditer(result.xml)]
    assert ("[kn_i]", "25") in motions


# --- Mutation: create / update / delete -------------------------------------------------


def test_m_create_vplus_surface_wind_block_from_helper() -> None:
    """Create + validation pass: IR -> surfaceWind / TAF wind block."""
    metar_xml = _surface_wind_inner({"wind_variable": True, "wind_speed_kt": 3, "station": "TNCM"})
    assert '<iwxxm:meanWindSpeed uom="[kn_i]">3</iwxxm:meanWindSpeed>' in metar_xml
    taf_xml = _taf_wind_block({"wind_variable": True, "wind_speed_kt": 3})
    assert '<iwxxm:meanWindSpeed uom="[kn_i]">3</iwxxm:meanWindSpeed>' in taf_xml


def test_m_create_vminus_helper_rejects_empty_speed() -> None:
    """Create + validation fail: no speed -> empty / omit (helper contract)."""
    assert _taf_wind_block({}) == ""
    assert _taf_wind_block({"wind_variable": True}) == ""


def test_m_update_vplus_taf_tempo_and_fm_keep_change_group_knots() -> None:
    """Update + validation pass: TEMPO/FM change winds keep KT values."""
    tempo = convert(_TAF_TEMPO_UPDATE, product="TAF", bulletin_date="2026-10-08")
    assert tempo.ok is True
    assert tempo.xml is not None
    speeds = _speeds(tempo.xml)
    assert ("[kn_i]", "12") in speeds
    assert ("[kn_i]", "3") in speeds

    fm = convert(_TAF_FM_UPDATE, product="TAF", bulletin_date="2026-10-08")
    assert fm.ok is True
    assert fm.xml is not None
    speeds_fm = _speeds(fm.xml)
    assert ("[kn_i]", "12") in speeds_fm
    assert ("[kn_i]", "2") in speeds_fm


def test_m_update_vplus_helper_prefers_mps_when_both_stored() -> None:
    """Update + validation pass: IR mutation preferring MPS over stale KT."""
    xml = _taf_wind_block(
        {
            "wind_variable": True,
            "wind_speed_mps": 4.0,
            "wind_speed_kt": 99,
            "wind_gust_mps": 8.0,
            "wind_gust_kt": 77,
        }
    )
    assert '<iwxxm:meanWindSpeed uom="m/s">4</iwxxm:meanWindSpeed>' in xml
    assert "99" not in xml
    assert "[kn_i]" not in xml


def test_m_update_vminus_helper_ignores_kt_when_mps_set_even_if_kt_wrong() -> None:
    """Update path: wrong companion KT must not leak when MPS is authoritative."""
    xml = _surface_wind_inner(
        {
            "wind_variable": True,
            "wind_speed_mps": 3,
            "wind_speed_kt": 0,  # would be the rounding trap if preferred
            "station": "TNCM",
        }
    )
    assert '<iwxxm:meanWindSpeed uom="m/s">3.0</iwxxm:meanWindSpeed>' in xml
    assert "[kn_i]" not in xml


def test_m_delete_allowed_missing_wind_emits_nil() -> None:
    """Delete + allowed: omitted wind -> nilReason missing surfaceWind."""
    result = convert(_MISSING_WIND, product="METAR", bulletin_date="2026-10-08")
    assert result.ok is True
    assert result.xml is not None
    assert "surfaceWind" in result.xml
    assert "nilReason" in result.xml
    assert "meanWindSpeed" not in result.xml
    assert "MISSING_WIND" in {issue.code for issue in lint(_MISSING_WIND, product="METAR").issues}


def test_m_delete_rejected_malformed_wind_quarantines() -> None:
    """Delete + rejected: malformed wind -> TRANSLATION_FAILED, no meanWindSpeed."""
    result = convert(_MALFORMED, product="METAR", bulletin_date="2026-10-24")
    assert result.ok is True
    assert any(issue.code == "TRANSLATION_FAILED" for issue in result.issues)
    assert result.xml is None or "meanWindSpeed" not in (result.xml or "")


# --- Failure / validation - -------------------------------------------------------------


def test_f_vminus_typo_and_malformed_wind_lint_and_convert() -> None:
    """F x V-: INVALID_WIND lint + convert quarantine (no fake 0 m/s)."""
    for tac in (_MALFORMED, _TYPO_WIND):
        codes = {issue.code for issue in lint(tac, product="METAR").issues}
        assert "INVALID_WIND" in codes
        result = convert(tac, product="METAR", bulletin_date="2026-10-24")
        assert any(issue.code == "TRANSLATION_FAILED" for issue in result.issues)
        xml = result.xml or ""
        assert 'meanWindSpeed uom="m/s">0' not in xml


def test_read_query_happy_calm_zero_knots() -> None:
    """Read/query happy path: calm 00000KT is legitimate 0 [kn_i], not unit loss."""
    tac = "METAR TNCM 081200Z 00000KT 9999 FEW020 28/24 Q1013="
    result = convert(tac, product="METAR", bulletin_date="2026-10-08")
    assert result.ok is True
    assert result.xml is not None
    _assert_first_speed(result.xml, uom="[kn_i]", spd="0")
