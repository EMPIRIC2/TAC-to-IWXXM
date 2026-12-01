"""BUG-2026-11-30 — US WST FROM-chains must resolve HTO (and peer) VOR ids.

Staging live-eval (2026-12-01T02:16:26Z) showed five US convective SIGMETs
failing convert with ``PARSE_ERROR: unknown VOR reference 'HTO'``. Offline
pytest misses the same idents when OurAirports is multi-country ambiguous
(HTO/SIE/ALB) or absent from the closed-source table (ACK/SAX).

[Corpus: product §F6] [Corpus: tests]
"""

from __future__ import annotations

from tac2iwxxm.geometry.reference_point import UnknownVOR, resolve_vor

from tac2iwxxm import convert

# Staging live-map place sigmet-3f472f3b25924b90 (snapshot 2026-12-01).
_HTO_43E = """\
WSUS31 KKCI 301555
MKCE WST 301555
CONVECTIVE SIGMET 43E
VALID UNTIL 1755Z
MA AND MA RI CSTL WTRS
FROM 30E BOS-140ENE ACK-190SE ACK-190SSE HTO-30E BOS
AREA TS MOV FROM 21055KT. TOPS TO FL330.
"""

# Staging live-map place sigmet-58f161fb72f06b7d — SAX/HTO/ECG chain.
_HTO_28E = """\
WSUS31 KKCI 301055
MKCE WST 301055
CONVECTIVE SIGMET 28E
VALID UNTIL 1255Z
NY NJ DE MD VA NC AND CSTL WTRS
FROM 20SSE SAX-90SSE HTO-70ESE ECG-ECG-20SSE SAX
AREA TS MOV FROM 20055KT. TOPS TO FL280.
"""

# Staging live-map place sigmet-7f45db85a52463e6 — ACK/SIE chain.
_SIE_41E = """\
WSUS31 KKCI 301455
MKCE WST 301455
CONVECTIVE SIGMET 41E
VALID UNTIL 1655Z
MA AND MA NH RI DE NJ NY MD CSTL WTRS
FROM 130NE ACK-190SE ACK-150SE SIE-30E BOS-130NE ACK
AREA TS MOV FROM 21055KT. TOPS TO FL330.
"""

# Staging live-map place sigmet-c0aa8d6b5525a675 — ACK/ORF/ALB chain.
_ALB_35E = """\
WSUS31 KKCI 301255
MKCE WST 301255
CONVECTIVE SIGMET 35E
VALID UNTIL 1455Z
MA RI CT NY NJ AND MA NH RI DE NJ NY MD CT VA CSTL WTRS
FROM 110NE ACK-140E ORF-70ENE ORF-20SSE ALB-110NE ACK
AREA TS MOV FROM 21055KT. TOPS TO FL330.
"""


def test_bug_2026_11_30_resolve_vor_hto_ack_sie_alb_sax() -> None:
    for code in ("HTO", "ACK", "SIE", "ALB", "SAX"):
        lat, lon = resolve_vor(code)
        assert -90.0 <= lat <= 90.0
        assert -180.0 <= lon <= 180.0


def test_bug_2026_11_30_hto_wst_chains_convert() -> None:
    for tac in (_HTO_43E, _HTO_28E, _SIE_41E, _ALB_35E):
        result = convert(
            tac,
            product="SIGMET",
            profile="us_nws_convective_sigmet",
            iwxxm_version="2023-1",
        )
        assert result.ok is True, [f"{i.code}: {i.message}" for i in result.issues]
        assert result.xml
        assert "unknown VOR" not in " ".join(i.message for i in result.issues)


def test_bug_2026_11_30_truly_unknown_vor_still_fails_closed() -> None:
    try:
        resolve_vor("ZZZ")
        raise AssertionError("expected UnknownVOR")
    except UnknownVOR:
        pass
    result = convert(
        _HTO_43E.replace("HTO", "ZZZ"),
        product="SIGMET",
        profile="us_nws_convective_sigmet",
        iwxxm_version="2023-1",
    )
    assert result.ok is False
    assert result.issues
    assert result.issues[0].code == "PARSE_ERROR"
    assert "ZZZ" in result.issues[0].message
