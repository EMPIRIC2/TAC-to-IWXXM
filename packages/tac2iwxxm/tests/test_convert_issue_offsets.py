"""T2.2 - ConvertIssue optional start/end when locatable (S011 / EV-008)."""

from __future__ import annotations

from tac2iwxxm.codec import json_encoder

from tac2iwxxm import ConvertIssue, convert


def test_convert_issue_accepts_optional_start_end() -> None:
    import msgspec

    issue = ConvertIssue(
        severity="error",
        code="PARSE_ERROR",
        message="missing wind group",
        start=12,
        end=18,
    )
    assert issue.start == 12
    assert issue.end == 18
    decoded = msgspec.json.decode(json_encoder.encode(issue), type=ConvertIssue)
    assert decoded.start == 12
    assert decoded.end == 18


def test_parse_error_spans_tac_content() -> None:
    tac = "  NOT A REPORT  "
    result = convert(tac, product="METAR")
    assert result.ok is False
    issue = result.issues[0]
    assert issue.code == "PARSE_ERROR"
    assert issue.start is not None
    assert issue.end is not None
    leading = len(tac) - len(tac.lstrip())
    stripped = tac.strip()
    assert issue.start == leading
    assert issue.end == leading + len(stripped)
