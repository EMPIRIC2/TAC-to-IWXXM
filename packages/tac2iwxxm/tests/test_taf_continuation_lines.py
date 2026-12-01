"""A multi-line TAF stays one forecast, and AMD NOT SKED is not an amendment.

Belize MANUAL_INPUT_2_2 / TAFMZBZ1_20260930120906: soft-preview historically showed
PARSE_ERROR on multiline paste. Reconstruct from caribbean harvest id 0003
(TAF MZBZ 301500Z …) — the zip XML only stored the soft-preview stub.
[Corpus: product §F6] [Corpus: product §F20] [Corpus: tests]
"""

from __future__ import annotations

import pytest
from tac2iwxxm.taf_lines import join_taf_entries, join_taf_lines, starts_taf_report

from tac2iwxxm import convert

_MKJP = "TAF MKJP 081700Z 0818/0918 09012KT 9999 SCT018\nBECMG 0902/0904 14008KT\nTEMPO 0906/0912 4000 -SHRA BKN014="
_TRAILER = "TAF MKJP 081200Z 0812/0912 12010KT 9999 FEW020 AMD NOT SKED="
_REAL_AMD = "TAF AMD MKJP 081200Z 0812/0912 12010KT 9999 FEW020 AMD NOT SKED="
# Provenance: tests/regression/caribbean_tester/fixtures/caribbean_tester_all.jsonl id=0003
# (BELIZE week-2 TAF; MANUAL_INPUT_2_2 / TAFMZBZ1_20260930120906 packet).
_BELIZE_SINGLE = (
    "TAF MZBZ 301500Z 3018/0118 11007KT 9999 SCT023 "
    "PROB30 TEMPO 3018/3021 TS FEW012CB "
    "PROB30 TEMPO 0106/0115 5000 SHRA BKN015="
)
_BELIZE_MULTI = (
    "TAF MZBZ 301500Z 3018/0118 11007KT 9999 SCT023\n"
    "PROB30 TEMPO 3018/3021 TS FEW012CB\n"
    "PROB30 TEMPO 0106/0115 5000 SHRA BKN015="
)
_BELIZE_TRUNCATED = "TAF MZBZ 301500Z 11007KT 9999 SCT023"
_ILLEGAL = "TAF NOTATAFLINE"


def test_three_line_mkjp_taf_is_one_forecast() -> None:
    result = convert(_MKJP, product="TAF", bulletin_date="2026-10-08")
    assert result.ok is True
    assert result.xml is not None
    assert result.xml.count("<iwxxm:TAF") == 1
    assert "BECMG" in result.xml or "BECOMING" in result.xml
    assert "TEMPO" in result.xml
    assert "PARSE_ERROR" not in [issue.code for issue in result.issues]


def test_continuation_lines_join_and_a_second_station_stays_separate() -> None:
    lines = [
        "TAF MKJP 081700Z 0818/0918 09012KT 9999 SCT018",
        "BECMG 0902/0904 14008KT",
        "TAF TNCM 081700Z 0818/0918 12010KT 9999 FEW020",
        "TEMPO 0906/0912 4000 -SHRA",
    ]
    joined = join_taf_lines(lines)
    assert len(joined) == 2
    assert joined[0].startswith("TAF MKJP")
    assert "BECMG 0902/0904 14008KT" in joined[0]
    assert joined[1].startswith("TAF TNCM")
    assert "TEMPO 0906/0912 4000 -SHRA" in joined[1]


def test_trailer_and_keywordless_header_and_blank_lines() -> None:
    assert starts_taf_report("MKJP 081200Z 0812/0912") is True
    assert starts_taf_report("TAF COR TNCM 081200Z") is True
    assert starts_taf_report("AMD NOT SKED") is False
    assert starts_taf_report("  ") is False
    joined = join_taf_lines(["", "TAF MKJP 081200Z 0812/0912 12010KT", "", "AMD NOT SKED"])
    assert joined == ["TAF MKJP 081200Z 0812/0912 12010KT AMD NOT SKED"]
    entries = join_taf_entries([("BECMG 0902/0904", 4), ("TAF MKJP 081200Z", 28), ("AMD NOT SKED", 48)])
    assert entries == [("BECMG 0902/0904", 4), ("TAF MKJP 081200Z AMD NOT SKED", 28)]


def test_amd_not_sked_does_not_set_amendment() -> None:
    result = convert(_TRAILER, product="TAF", bulletin_date="2026-10-08")
    assert result.ok is True
    assert result.xml is not None
    assert 'reportStatus="NORMAL"' in result.xml
    assert 'reportStatus="AMENDMENT"' not in result.xml


def test_real_amd_still_sets_amendment_when_the_trailer_is_also_present() -> None:
    result = convert(_REAL_AMD, product="TAF", bulletin_date="2026-10-08")
    assert result.ok is True
    assert result.xml is not None
    assert 'reportStatus="AMENDMENT"' in result.xml


def test_a_line_that_is_not_a_taf_still_fails_in_plain_language() -> None:
    result = convert("HELLO WORLD", product="TAF", bulletin_date="2026-10-08")
    assert result.ok is False
    assert any(issue.code == "PARSE_ERROR" and issue.message == "unable to parse TAF header" for issue in result.issues)


@pytest.mark.parametrize(
    ("tac", "expect_success"),
    [
        (_BELIZE_SINGLE, True),
        (_BELIZE_MULTI, True),
        (_BELIZE_TRUNCATED, False),
        (_ILLEGAL, False),
        ("HELLO WORLD", False),
    ],
    ids=[
        "belize-single",
        "belize-multi",
        "belize-truncated",
        "illegal-header",
        "non-taf",
    ],
)
def test_belize_manual_input_2_2_multiline_matrix(tac: str, expect_success: bool) -> None:
    """Success / failure / validation matrix for Belize multiline vs truncated TAF."""
    result = convert(tac, product="TAF", bulletin_date="2026-09-30")
    header_fail = any("unable to parse TAF header" in issue.message for issue in result.issues)
    if expect_success:
        assert result.ok is True
        assert result.xml is not None
        assert "MZBZ" in result.xml
        assert result.xml.count("<iwxxm:TAF") == 1
        assert not header_fail
        assert "TEMPO" in result.xml or "PROBABILITY" in result.xml.upper()
    else:
        assert header_fail


def test_belize_continuation_lines_join_before_convert() -> None:
    lines = [line for line in _BELIZE_MULTI.splitlines() if line.strip()]
    joined = join_taf_lines(lines)
    assert joined == [_BELIZE_SINGLE]
    assert starts_taf_report(lines[0]) is True
    assert starts_taf_report(lines[1]) is False
