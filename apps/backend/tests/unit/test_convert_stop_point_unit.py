"""Where a failed convert stopped: group index, count, role and fix hint (TR-11).

[Corpus: api §POST /api/v1/convert] [Corpus: fr FR-085] [Corpus: tests TC-UIR-201]
"""

from __future__ import annotations

from dataclasses import dataclass
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from src.api import app
from src.models.conversion import ConversionIssue, ConversionIssueSeverity
from src.utilities import convert_stop_point as sp

BAD_TIME = "METAR TTPP 1118Z 09012KT 9999 FEW022 31/24 Q1013="
GOOD = "METAR TTPP 111800Z 09012KT 9999 FEW022 31/24 Q1013="


@dataclass
class _Issue:
    severity: object
    code: str | None = None
    message: str | None = None
    location: str | None = None
    layer: str | None = None
    start: int | None = None
    end: int | None = None
    hint: str | None = None


def test_tac_groups_keeps_offsets_and_terminator() -> None:
    groups = sp.tac_groups("METAR  ZZZZ\n021200Z=")
    assert [(g.start, g.end, g.token) for g in groups] == [(0, 5, "METAR"), (7, 11, "ZZZZ"), (12, 20, "021200Z=")]


def test_first_blocking_reads_enum_and_string_severities() -> None:
    warn = _Issue(ConversionIssueSeverity.WARNING)
    err = _Issue(ConversionIssueSeverity.CRITICAL, code="X")
    assert sp.first_blocking([warn, err]) is err
    assert sp.first_blocking([_Issue("Error ", code="Y")]).code == "Y"  # type: ignore[union-attr]
    assert sp.first_blocking([warn, _Issue(None)]) is None


@pytest.mark.parametrize(
    ("location", "layer", "role"),
    [
        ("station", None, "station identifier"),
        (None, "airport_icao", "station identifier"),
        ("nowhere", "also-nowhere", "report"),
        (None, None, "report"),
    ],
)
def test_group_role(location: str | None, layer: str | None, role: str) -> None:
    assert sp.group_role(_Issue("error", location=location, layer=layer)) == role


def test_fix_hint_prefers_role_advice_then_issue_hint_then_generic() -> None:
    assert sp.fix_hint("surface wind", "X", "ignored").startswith("Write the wind")
    assert sp.fix_hint("report", "QQ", "  Use Q and four digits.  ") == "Use Q and four digits."
    assert sp.fix_hint("report", "QQ", "  ") == "Check the group QQ against the report format, then convert again."


@pytest.mark.parametrize("code", ["AUTO_MISPLACED", "COR_MISPLACED", "NIL_MISPLACED", "NIL_AUTO_CONFLICT"])
def test_fix_hint_rule_advice_beats_report_type_advice(code: str) -> None:
    hint = sp.fix_hint("report type", "AUTO", None, code)
    assert not hint.startswith("Start the report with its type")
    assert hint[0].isupper()


def test_fix_hint_unlisted_code_keeps_role_advice() -> None:
    assert sp.fix_hint("report type", "XX", None, "FIRST_GROUPS_FORMAT").startswith("Start the report with its type")


def test_stop_point_on_single_token_span() -> None:
    issue = _Issue("error", code="WIND", message="bad wind", location="wind", start=17, end=24)
    point = sp.build_stop_point(BAD_TIME, [issue])
    assert point is not None
    assert (point.group_index, point.group_count, point.token) == (4, 8, "09012KT")
    assert point.group_role == "surface wind"
    assert point.unchecked_groups == 4
    assert (point.start, point.end) == (17, 24)


def test_stop_point_whole_report_span_uses_role_position() -> None:
    issue = _Issue("critical", code="MISSING_OBS_TIME", message="missing", location="time", start=0, end=49)
    point = sp.build_stop_point(BAD_TIME, [issue])
    assert point is not None
    assert (point.group_index, point.token, point.group_role) == (3, "1118Z", "observation time")


def test_stop_point_without_span_or_known_role_points_at_first_group() -> None:
    point = sp.build_stop_point("SIGMET X", [_Issue("error", code=None, message=None)])
    assert point is not None
    assert point.group_index == 1
    assert point.message == "Report has an error"
    assert point.fix_hint.startswith("Check the group SIGMET")


def test_stop_point_span_past_the_last_group_falls_back_to_role() -> None:
    issue = _Issue("error", location="station", start=200, end=210)
    point = sp.build_stop_point(BAD_TIME, [issue])
    assert point is not None
    assert point.group_index == 2


def test_stop_point_role_position_is_capped_by_group_count() -> None:
    point = sp.build_stop_point("METAR", [_Issue("error", location="time")])
    assert point is not None
    assert point.group_index == 1


def test_stop_point_none_when_nothing_blocks_or_empty() -> None:
    assert sp.build_stop_point(GOOD, [_Issue("warning")]) is None
    assert sp.build_stop_point("   ", [_Issue("error")]) is None


@pytest.mark.parametrize(
    ("tac", "location", "index", "token"),
    [
        ("METAR TTPP 111800Z 09012KT 9999 FEW022 15/X8 Q1013=", "temperature", 7, "15/X8"),
        ("METAR TTPP 111800Z 09012KT 9999 FEW022 15/10 QX=", "pressure", 8, "QX="),
        ("METAR TTPP 111800Z 9999 FEW022 15/10 Q1013=", "wind", 4, "9999"),
        ("TAF TTPP 111700Z 11/12 09012KT 9999=", "valid", 4, "11/12"),
        ("METAR TTPP 111800Z 09012KT 9999=", "cloud", 5, "9999="),
    ],
)
def test_stop_point_finds_a_malformed_or_missing_group(location: str, tac: str, index: int, token: str) -> None:
    point = sp.build_stop_point(tac, [_Issue("error", location=location, start=0, end=len(tac))])
    assert point is not None
    assert (point.group_index, point.token) == (index, token)


def test_stop_point_for_convert_skips_uploads_and_blank_text() -> None:
    lint = SimpleNamespace(issues=[_Issue("error", location="station", start=6, end=10)])
    assert sp.stop_point_for_convert(BAD_TIME, [object()], lint, []) is None
    assert sp.stop_point_for_convert("  ", None, lint, []) is None
    point = sp.stop_point_for_convert(BAD_TIME, None, lint, [])
    assert point is not None
    assert point.token == "TTPP"
    convert_issue = ConversionIssue(
        source="x", message="m", severity=ConversionIssueSeverity.ERROR, layer="airport_icao"
    )
    point = sp.stop_point_for_convert(BAD_TIME, None, None, [convert_issue])
    assert point is not None
    assert point.group_index == 2


def test_convert_endpoint_reports_where_it_stopped() -> None:
    client = TestClient(app)
    response = client.post("/api/v1/convert", data={"manual_text": BAD_TIME, "product": "METAR"})
    assert response.status_code == 200
    stopped = response.json()["stopped_at"]
    assert stopped["group_index"] == 3
    assert stopped["group_count"] == 8
    assert stopped["group_role"] == "observation time"
    assert stopped["token"] == "1118Z"
    assert stopped["fix_hint"]
    ok = client.post("/api/v1/convert", data={"manual_text": GOOD, "product": "METAR"})
    assert ok.status_code == 200
    assert ok.json()["stopped_at"] is None


def test_convert_misplaced_auto_says_where_auto_goes() -> None:
    client = TestClient(app)
    response = client.post(
        "/api/v1/convert",
        data={"manual_text": "METAR AUTO TTPP 111800Z 09012KT 9999 FEW022 31/24 Q1013=", "product": "METAR"},
    )
    assert response.status_code == 200
    stopped = response.json()["stopped_at"]
    assert stopped["code"] == "AUTO_MISPLACED"
    assert stopped["token"] == "AUTO"
    assert stopped["fix_hint"].startswith("Put AUTO straight after the day and time")
