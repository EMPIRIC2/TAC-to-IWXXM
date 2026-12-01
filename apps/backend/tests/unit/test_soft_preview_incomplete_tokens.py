"""Soft-preview incomplete token promotion (time / visibility / cloud).

TC-F7-003 / TC-F15: convert preview=true returns catalogued codes on failed_spans
and ok=false when visibility/time errors are present.

[Corpus: product §F7] [Corpus: product §F10] [Corpus: product §F15] [Corpus: api] [Corpus: tests]
"""

from __future__ import annotations

from types import SimpleNamespace

from fastapi.testclient import TestClient
from src.routers import conversion as conversion_router
from src.schemas.conversion import ConversionIssueSeverity
from src.utilities.soft_preview_incomplete import (
    failed_spans_for_preview_convert,
    fill_soft_preview_convert_failure,
    incomplete_code_soft_fails,
    is_incomplete_token_code,
    soft_fail_from_incomplete_spans,
    spans_from_incomplete_issues,
    wire_convert_issues,
)


def test_classifier_success_and_failure_matrix() -> None:
    """Validation± / mutation-shaped classifier permutations."""
    assert is_incomplete_token_code("MISSING_VISIBILITY")
    assert is_incomplete_token_code("missing_obs_time")
    assert not is_incomplete_token_code("REMARKS_EXCLUDED")
    assert incomplete_code_soft_fails("MISSING_VISIBILITY", "error")
    assert not incomplete_code_soft_fails("VISIBILITY_MISSING_AS_SOLIDUS", "warning")
    spans = spans_from_incomplete_issues(
        [
            {"code": "MISSING_VISIBILITY", "message": "missing vis", "severity": "error"},
            {"code": "REMARKS_EXCLUDED", "message": "skip me", "severity": "info"},
        ],
        tac_text="METAR TKPK 232100Z 12012KT FEW014 29/25 Q1013=",
    )
    assert spans
    assert spans[0]["code"] == "MISSING_VISIBILITY"
    assert all(s["code"] != "REMARKS_EXCLUDED" for s in spans)
    assert soft_fail_from_incomplete_spans(spans)
    warn_only = spans_from_incomplete_issues(
        [
            {
                "code": "VISIBILITY_MISSING_AS_SOLIDUS",
                "message": "////",
                "severity": "warning",
                "start": 0,
                "end": 4,
            }
        ],
        tac_text="",
    )
    assert warn_only
    assert not soft_fail_from_incomplete_spans(warn_only)
    assert spans_from_incomplete_issues(None) == []
    assert (
        spans_from_incomplete_issues(
            [{"code": "MISSING_VISIBILITY", "message": "no tac"}],
            tac_text="",
        )
        == []
    )


class _LocIssue:
    def __init__(self) -> None:
        self.code = "PARSE_ERROR"
        self.message = "bad group"
        self.severity = "error"
        self.location = "wind"
        self.start = 10
        self.end = 14


class _IncompleteIssue:
    def __init__(self) -> None:
        self.code = "MISSING_VISIBILITY"
        self.message = "missing vis"
        self.severity = "error"
        self.location = None
        self.start = None
        self.end = None


def test_preview_convert_helpers_prefer_locators_and_fill_envelope() -> None:
    """Helpers keep locator spans, fall back to incomplete, and fill ok=false."""

    def _sev(value: object) -> str:
        return str(value or "error").lower()

    located = failed_spans_for_preview_convert([_LocIssue()], tac_text="METAR X")
    assert located == [{"start": 10, "end": 14, "code": "PARSE_ERROR", "message": "bad group"}]
    fallback = failed_spans_for_preview_convert(
        [_IncompleteIssue()],
        tac_text="METAR TKPK 232100Z 12012KT FEW014 29/25 Q1013=",
    )
    assert fallback
    assert fallback[0]["code"] == "MISSING_VISIBILITY"
    wire = wire_convert_issues([_LocIssue()], severity_normalizer=_sev)
    assert wire[0]["code"] == "PARSE_ERROR"
    assert wire[0]["severity"] == "error"
    fill_soft_preview_convert_failure(
        None,
        issues=[_IncompleteIssue()],
        tac_text="METAR X",
        severity_normalizer=_sev,
    )
    envelope: dict[str, object] = {"ok": True}
    fill_soft_preview_convert_failure(
        envelope,
        issues=[_IncompleteIssue()],
        tac_text="METAR TKPK 232100Z 12012KT FEW014 29/25 Q1013=",
        severity_normalizer=_sev,
    )
    assert envelope["ok"] is False
    assert envelope["failed_spans"]
    assert envelope["convert_issues"]


def test_api_soft_preview_missing_visibility_catalogued(
    client: TestClient,
) -> None:
    """Create+validation fail: preview convert returns MISSING_VISIBILITY + ok=false."""
    tac = "METAR TKPK 232100Z 12012KT FEW014CB 29/25 Q1013="
    response = client.post(
        "/api/v1/convert",
        data={
            "manual_text": tac,
            "product": "METAR",
            "preview": "true",
            "lint": "true",
            "bulletin_date": "2026-10-23",
            "validate_output": "false",
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body.get("ok") is False
    codes = {i.get("code") for i in (body.get("issues") or [])}
    assert "MISSING_VISIBILITY" in codes
    span_codes = {s.get("code") for s in (body.get("failed_spans") or [])}
    assert "MISSING_VISIBILITY" in span_codes


def test_api_soft_preview_incomplete_time_prefers_catalogued_code(
    client: TestClient,
) -> None:
    """Failure mode: incomplete ////Z time → MISSING_OBS_TIME on issues/spans."""
    tac = "METAR TKPK ////Z 12012KT 9999 FEW014 29/25 Q1013="
    response = client.post(
        "/api/v1/convert",
        data={
            "manual_text": tac,
            "product": "METAR",
            "preview": "true",
            "lint": "true",
            "bulletin_date": "2026-10-23",
            "validate_output": "false",
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body.get("ok") is False
    codes = {i.get("code") for i in (body.get("issues") or [])}
    assert "MISSING_OBS_TIME" in codes
    span_codes = {s.get("code") for s in (body.get("failed_spans") or [])}
    assert "MISSING_OBS_TIME" in span_codes


def test_api_soft_preview_cloud_solidus_noted(client: TestClient) -> None:
    """Read/query happy notes: FEW/// and ////// surface solidus catalog codes."""
    for tac in (
        "METAR TKPK 232100Z 12012KT 9999 FEW/// 29/25 Q1013=",
        "METAR TKPK 232100Z 12012KT 9999 ////// 29/25 Q1013=",
    ):
        response = client.post(
            "/api/v1/convert",
            data={
                "manual_text": tac,
                "product": "METAR",
                "preview": "true",
                "lint": "true",
                "bulletin_date": "2026-10-23",
                "validate_output": "false",
            },
        )
        assert response.status_code == 200
        body = response.json()
        codes = {i.get("code") for i in (body.get("issues") or [])}
        assert "MISSING_MANDATORY_DIGIT_AS_SOLIDUS" in codes, tac


def test_api_hard_convert_missing_vis_still_returns_xml(client: TestClient) -> None:
    """Update-path equivalent hard convert: lint error present, XML downloadable."""
    tac = "METAR TKPK 232100Z 12012KT FEW014CB 29/25 Q1013="
    response = client.post(
        "/api/v1/convert",
        data={
            "manual_text": tac,
            "product": "METAR",
            "preview": "false",
            "lint": "true",
            "bulletin_date": "2026-10-23",
            "validate_output": "false",
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body.get("results")
    codes = {i.get("code") for i in (body.get("issues") or [])}
    assert "MISSING_VISIBILITY" in codes


def test_absorb_soft_preview_synthesizes_incomplete_convert_issue_spans() -> None:
    """Soft ok=false without failed_spans synthesizes spans from convert_issues."""
    acc = conversion_router._ConvertAccumulator()
    acc.absorb_soft_preview(
        {
            "ok": False,
            "failed_spans": [],
            "convert_issues": [
                {
                    "code": "MISSING_VISIBILITY",
                    "message": "missing vis",
                    "severity": "error",
                    "start": 20,
                    "end": 24,
                }
            ],
        },
        preview=True,
        source="manual",
        base_offset=5,
    )
    assert acc.preview_saw_soft_fail is True
    assert acc.preview_failed_spans
    assert acc.preview_failed_spans[0].code == "MISSING_VISIBILITY"
    assert acc.preview_failed_spans[0].start == 25
    assert acc.preview_failed_spans[0].end == 29


def test_absorb_incomplete_tokens_adds_soft_preview_partial_issue() -> None:
    """Lint incomplete soft-fail codes promote SOFT_PREVIEW_PARTIAL once."""
    acc = conversion_router._ConvertAccumulator()
    lint_report = SimpleNamespace(
        issues=[
            SimpleNamespace(
                code="MISSING_OBS_TIME",
                message="incomplete time",
                severity="error",
                start=12,
                end=17,
            )
        ]
    )
    conversion_router._absorb_soft_preview_incomplete_tokens(
        lint_report,
        acc=acc,
        preview=True,
        tac_text="METAR TKPK ////Z 12012KT 9999 FEW014 29/25 Q1013=",
    )
    assert acc.preview_saw_soft_fail is True
    assert any(s.code == "MISSING_OBS_TIME" for s in acc.preview_failed_spans)
    assert any(i.code == "SOFT_PREVIEW_PARTIAL" for i in acc.issues)
    # Idempotent: second absorb must not duplicate SOFT_PREVIEW_PARTIAL.
    conversion_router._absorb_soft_preview_incomplete_tokens(
        lint_report,
        acc=acc,
        preview=True,
        tac_text="METAR TKPK ////Z 12012KT 9999 FEW014 29/25 Q1013=",
    )
    assert sum(1 for i in acc.issues if i.code == "SOFT_PREVIEW_PARTIAL") == 1
    assert ConversionIssueSeverity.ERROR in {i.severity for i in acc.issues}
