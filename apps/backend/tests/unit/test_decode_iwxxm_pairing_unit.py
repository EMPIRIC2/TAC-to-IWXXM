"""Decode adds the IWXXM element and excerpt per group (TR-11, FR-087).

[Corpus: api §POST /api/v1/decode-tac] [Corpus: fr FR-087] [Corpus: tests TC-UIR-202]
"""

from __future__ import annotations

from dataclasses import dataclass
from unittest.mock import patch

from fastapi.testclient import TestClient
from src.api import app
from src.utilities import decode_iwxxm_pairing as pairing

METAR = "METAR TTPP 111800Z 09012KT 9999 FEW022 31/24 Q1013 NOSIG="


@dataclass
class _Seg:
    start: int
    end: int


def test_element_fragments_by_name_and_occurrence() -> None:
    xml = '<a xmlns="urn:x" xmlns:b="urn:b"><b:c>1</b:c><b:c>2</b:c><!-- note --></a>'
    out = pairing.element_fragments(xml)
    assert out[("c", 0)] == "<b:c>1</b:c>"
    assert out[("c", 1)] == "<b:c>2</b:c>"
    assert ("a", 0) in out


def test_dedent_lines_up_the_closing_tag() -> None:
    text = "<a>\n      <b/>\n    </a>"
    assert pairing._dedent(text) == "<a>\n  <b/>\n</a>"
    assert pairing._dedent("<a/>") == "<a/>"
    assert pairing._dedent("<a>\nx\n  </a>") == "<a>\nx\n</a>"


def test_element_fragments_bad_xml_is_empty() -> None:
    assert pairing.element_fragments("<not closed") == {}


def test_clip_caps_lines_and_chars() -> None:
    many = "\n".join(f"line{i}" for i in range(30))
    clipped = pairing._clip(many)
    assert clipped.endswith("…")
    assert clipped.count("\n") == pairing.MAX_FRAGMENT_LINES
    long = "x" * (pairing.MAX_FRAGMENT_CHARS + 50)
    assert len(pairing._clip(long)) == pairing.MAX_FRAGMENT_CHARS + 2
    assert pairing._clip("short") == "short"


def test_pair_segments_metar() -> None:
    segs = [_Seg(0, 5), _Seg(6, 10), _Seg(19, 26), _Seg(56, 57)]
    paired = pairing.pair_segments(METAR, "METAR", segs)
    assert paired[1].element == "designator"
    assert paired[2].element == "surfaceWind"
    assert paired[2].fragment is not None
    assert "meanWindSpeed" in paired[2].fragment
    # The terminator has no element in the trace.
    assert paired[3] == pairing.GroupIwxxm(None, None)


def test_pair_segments_without_product_or_text() -> None:
    assert pairing.pair_segments(METAR, None, [_Seg(0, 5)]) == [pairing.GroupIwxxm(None, None)]
    assert pairing.pair_segments("  ", "METAR", [_Seg(0, 1)]) == [pairing.GroupIwxxm(None, None)]


def test_pair_segments_survives_convert_failure() -> None:
    with patch.object(pairing, "convert", side_effect=RuntimeError("boom")):
        assert pairing.pair_segments(METAR, "METAR", [_Seg(0, 5)]) == [pairing.GroupIwxxm(None, None)]


def test_pair_segments_with_empty_xml() -> None:
    class _Result:
        xml = None

    with patch.object(pairing, "convert", return_value=_Result()):
        out = pairing.pair_segments(METAR, "METAR", [_Seg(6, 10)])
    assert out == [pairing.GroupIwxxm(None, None)]


def test_decode_endpoint_include_iwxxm() -> None:
    client = TestClient(app)
    plain = client.post("/api/v1/decode-tac", files={"manual_text": (None, METAR), "product": (None, "METAR")})
    assert plain.status_code == 200
    assert all(seg["iwxxm_element"] is None for seg in plain.json()["segments"])
    paired = client.post(
        "/api/v1/decode-tac",
        files={"manual_text": (None, METAR), "product": (None, "METAR"), "include_iwxxm": (None, "true")},
    )
    assert paired.status_code == 200
    by_code = {seg["code"]: seg for seg in paired.json()["segments"]}
    assert by_code["09012KT"]["iwxxm_element"] == "surfaceWind"
    assert "<iwxxm:surfaceWind>" in by_code["09012KT"]["iwxxm_fragment"]
    assert by_code["Q1013"]["explanation"].startswith("QNH 1013")


def test_identifier_excerpt_must_hold_the_group_text() -> None:
    assert pairing._checked("designator", "<aixm:designator>27L</aixm:designator>", "RERA") == pairing.GroupIwxxm(
        None, None
    )
    assert pairing._checked("designator", "<d>TTPP</d>", "TTPP") == pairing.GroupIwxxm("designator", "<d>TTPP</d>")
    assert pairing._checked("qnh", None, "Q1013") == pairing.GroupIwxxm("qnh", None)
