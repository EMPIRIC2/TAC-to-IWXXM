"""Promote incomplete TAC tokens into soft-preview failed_spans.

Caribbean / NMHS feedback: soft preview must note missing or incomplete time,
visibility, and cloud height tokens before hard convert — catalogued codes, not
silent drop.

[Corpus: product §F7] [Corpus: product §F10] [Corpus: product §F15] [Corpus: api]
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any, cast

# Align with tac2iwxxm.soft_preview_incomplete.INCOMPLETE_TOKEN_* (keep local to
# avoid optional import cycles in flat backend layouts).
INCOMPLETE_TOKEN_CODES: frozenset[str] = frozenset(
    {
        "MISSING_OBS_TIME",
        "MISSING_VISIBILITY",
        "MISSING_TEMP_DEWPOINT",
        "MISSING_WIND",
        "MISSING_QNH",
        "MISSING_MANDATORY_DIGIT_AS_SOLIDUS",
        "VISIBILITY_MISSING_AS_SOLIDUS",
        "CLOUD_TYPE_NOT_OBSERVABLE",
    }
)

INCOMPLETE_TOKEN_SOFT_FAIL_CODES: frozenset[str] = frozenset(
    {
        "MISSING_OBS_TIME",
        "MISSING_VISIBILITY",
        "MISSING_TEMP_DEWPOINT",
        "MISSING_WIND",
        "MISSING_QNH",
    }
)


def is_incomplete_token_code(code: str | None) -> bool:
    """
    Return True when ``code`` is a pre-convert incomplete-token catalog id.

    Parameters
    ----------
    code
        Issue catalog code, or None.

    Returns
    -------
    bool
        True when the code is in ``INCOMPLETE_TOKEN_CODES``.
    """
    return str(code or "").strip().upper() in INCOMPLETE_TOKEN_CODES


def incomplete_code_soft_fails(code: str | None, severity: str | None = None) -> bool:
    """
    Return True when soft-preview envelope must be ok=false for this finding.

    Parameters
    ----------
    code
        Issue catalog code.
    severity
        Optional severity; error/critical required for soft-fail codes.

    Returns
    -------
    bool
        True when the finding should force soft-preview ``ok=false``.
    """
    token = str(code or "").strip().upper()
    if token not in INCOMPLETE_TOKEN_SOFT_FAIL_CODES:
        return False
    sev = str(severity or "error").strip().lower()
    return sev in {"error", "critical"}


def _issue_fields(raw: object) -> tuple[str, str, int | None, int | None, str | None]:
    """
    Normalize dict or attribute-bearing issue objects to wire fields.

    Parameters
    ----------
    raw
        Issue dict or object with code/message/start/end/severity.

    Returns
    -------
    tuple[str, str, int | None, int | None, str | None]
        ``(code, message, start, end, severity)``.
    """
    if isinstance(raw, dict):
        data = cast(dict[str, object], raw)
        code = str(data.get("code") or "").strip()
        message = str(data.get("message") or code or "Incomplete TAC token")
        start_raw = data.get("start")
        end_raw = data.get("end")
        severity_raw = data.get("severity")
    else:
        code = str(getattr(raw, "code", "") or "").strip()
        message = str(getattr(raw, "message", "") or code or "Incomplete TAC token")
        start_raw = getattr(raw, "start", None)
        end_raw = getattr(raw, "end", None)
        severity_raw = getattr(raw, "severity", None)
    start = int(start_raw) if isinstance(start_raw, (int, float)) else None
    end = int(end_raw) if isinstance(end_raw, (int, float)) else None
    severity = str(severity_raw) if severity_raw is not None else None
    return code, message, start, end, severity


def spans_from_incomplete_issues(
    issues: list[Any] | tuple[Any, ...] | None,
    *,
    tac_text: str = "",
    base_offset: int = 0,
) -> list[dict[str, Any]]:
    """
    Build soft-preview failed_spans for incomplete-token issues.

    Prefer issue start/end when present; otherwise span the whole TAC so the
    Failed-TAC cue still fires.

    Parameters
    ----------
    issues
        Lint or convert issue objects / dicts with code/message/start/end.
    tac_text
        TAC used when synthesizing a full-buffer span.
    base_offset
        Offset into a multi-report paste buffer.

    Returns
    -------
    list[dict[str, Any]]
        Wire-shaped failed_span dicts (start, end, code, message).
    """
    out: list[dict[str, Any]] = []
    if not issues:
        return out
    for raw in issues:
        code, message, start, end, severity = _issue_fields(raw)
        if not is_incomplete_token_code(code):
            continue
        if start is None or end is None:
            if not tac_text:
                continue
            start = 0
            end = len(tac_text)
        out.append(
            {
                "start": start + base_offset,
                "end": end + base_offset,
                "code": code.upper(),
                "message": message,
                "severity": severity or "",
            }
        )
    return out


def soft_fail_from_incomplete_spans(spans: list[dict[str, Any]]) -> bool:
    """
    Return True when any incomplete span should force soft-preview ok=false.

    Parameters
    ----------
    spans
        Wire-shaped failed_span dicts with code/severity.

    Returns
    -------
    bool
        True when any span is a soft-fail incomplete-token finding.
    """
    return any(incomplete_code_soft_fails(span.get("code"), span.get("severity")) for span in spans)


def wire_convert_issues(
    issues: list[Any] | tuple[Any, ...] | None,
    *,
    severity_normalizer: Callable[[object], str],
) -> list[dict[str, Any]]:
    """
    Map convert issues to soft-preview ``convert_issues`` wire dicts.

    Parameters
    ----------
    issues
        Convert issue objects with severity/code/message/location/start/end.
    severity_normalizer
        Maps raw severity values to wire severity strings.

    Returns
    -------
    list[dict[str, Any]]
        Soft-preview ``convert_issues`` payloads.
    """
    return [
        {
            "severity": severity_normalizer(getattr(issue, "severity", None)),
            "code": str(getattr(issue, "code", "") or ""),
            "message": str(getattr(issue, "message", "") or ""),
            "location": getattr(issue, "location", None),
            "start": getattr(issue, "start", None),
            "end": getattr(issue, "end", None),
        }
        for issue in (issues or [])
    ]


def failed_spans_for_preview_convert(
    issues: list[Any] | tuple[Any, ...] | None,
    *,
    tac_text: str,
) -> list[dict[str, Any]]:
    """
    Prefer locator spans; fall back to incomplete-token spans.

    Parameters
    ----------
    issues
        Convert issue objects that may carry start/end locators.
    tac_text
        TAC used when synthesizing incomplete-token spans.

    Returns
    -------
    list[dict[str, Any]]
        Wire-shaped failed_span dicts for the soft-preview envelope.
    """
    failed_spans = [
        {
            "start": int(issue.start),
            "end": int(issue.end),
            "code": issue.code,
            "message": issue.message,
        }
        for issue in (issues or [])
        if getattr(issue, "start", None) is not None and getattr(issue, "end", None) is not None
    ]
    if failed_spans:
        return failed_spans
    return [
        {
            "start": int(span["start"]),
            "end": int(span["end"]),
            "code": span["code"],
            "message": span.get("message"),
        }
        for span in spans_from_incomplete_issues(list(issues or []), tac_text=tac_text)
    ]


def fill_soft_preview_convert_failure(
    soft_preview_out: dict[str, Any] | None,
    *,
    issues: list[Any] | tuple[Any, ...] | None,
    tac_text: str,
    severity_normalizer: Callable[[object], str],
) -> None:
    """
    Write ok=false soft-preview envelope for a preview convert failure.

    Parameters
    ----------
    soft_preview_out
        Mutable soft-preview dict to clear and refill; ignored when None.
    issues
        Convert issues that caused the preview failure.
    tac_text
        TAC used when synthesizing incomplete-token spans.
    severity_normalizer
        Maps raw severity values to wire severity strings.
    """
    if soft_preview_out is None:
        return
    soft_preview_out.clear()
    soft_preview_out["ok"] = False
    soft_preview_out["failed_spans"] = failed_spans_for_preview_convert(issues, tac_text=tac_text)
    soft_preview_out["convert_issues"] = wire_convert_issues(issues, severity_normalizer=severity_normalizer)
