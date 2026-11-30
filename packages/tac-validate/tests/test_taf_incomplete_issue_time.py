"""TAF incomplete issue-time tokens (Belize ``15055Z`` vs ``151055Z``).

Combinatorial matrix: success / failure x validation pass/fail; mutation N/A
(pure validator). Detect-only - never auto-correct truncated forms.

[Corpus: product §F15/F20] [Corpus: tests]
"""

from __future__ import annotations

import pytest
from tac_validate.api import lint
from tac_validate.time_tokens import (
    classify_issue_time_token,
    find_taf_issue_time_hit,
    incomplete_issue_time_message,
)

_GOOD = "TAF MZBZ 151055Z 1512/1618 09010KT 9999 FEW020 SCT040="
_TRUNCATED = "TAF MZBZ 15055Z 1512/1618 09010KT 9999 FEW020 SCT040="
_MISSING_Z = "TAF MZBZ 151055 1512/1618 09010KT 9999 FEW020 SCT040="
_OVERLONG = "TAF MZBZ 1510557Z 1512/1618 09010KT 9999 FEW020 SCT040="
_MISSING = "TAF MZBZ 1512/1618 09010KT 9999 FEW020 SCT040="


@pytest.mark.parametrize(
    ("token", "kind"),
    [
        ("151055Z", "ok"),
        ("15055Z", "truncated"),
        ("15105Z", "truncated"),
        ("151055", "missing_z"),
        ("1510557Z", "overlong"),
        ("15A55Z", "invalid"),
        ("1512/1618", None),
    ],
)
def test_classify_issue_time_token_matrix(token: str, kind: str | None) -> None:
    """V+/V-: classifier covers valid, truncated, missing Z, overlong, invalid."""
    assert classify_issue_time_token(token) == kind


def test_find_hit_spans_truncated_token() -> None:
    """S/F: truncated token after station is located with character spans."""
    core = _TRUNCATED.upper().rstrip("=")
    tokens = core.split()
    hit = find_taf_issue_time_hit(tokens, core=core, body_start=0)
    assert hit is not None
    assert hit.token == "15055Z"
    assert hit.kind == "truncated"
    assert core[hit.start : hit.end] == "15055Z"


def test_lint_truncated_belize_15055z_is_incomplete_not_missing() -> None:
    """F / V-: Belize MANUAL_INPUT_5 truncated issue time → INCOMPLETE_ISSUE_TIME."""
    report = lint(_TRUNCATED, product="TAF")
    codes = [i.code for i in report.issues]
    assert "INCOMPLETE_ISSUE_TIME" in codes
    assert "MISSING_ISSUE_TIME" not in codes
    issue = next(i for i in report.issues if i.code == "INCOMPLETE_ISSUE_TIME")
    assert "15055Z" in issue.message
    assert "ddhhmmZ" in issue.message
    assert "will not invent" in issue.message.lower()


def test_lint_valid_151055z_has_no_time_errors() -> None:
    """S / V+: valid six-digit issue time is accepted."""
    report = lint(_GOOD, product="TAF")
    assert not any(i.code in {"INCOMPLETE_ISSUE_TIME", "MISSING_ISSUE_TIME"} for i in report.issues)


@pytest.mark.parametrize(
    ("tac", "code", "needle"),
    [
        (_MISSING_Z, "INCOMPLETE_ISSUE_TIME", "151055"),
        (_OVERLONG, "INCOMPLETE_ISSUE_TIME", "1510557Z"),
        (_MISSING, "MISSING_ISSUE_TIME", "missing"),
    ],
)
def test_lint_issue_time_validation_failures(tac: str, code: str, needle: str) -> None:
    """V- permutations: missing Z, overlong, and fully missing issue time."""
    report = lint(tac, product="TAF")
    match = next(i for i in report.issues if i.code == code)
    assert needle.lower() in match.message.lower()


def test_message_never_embeds_autocorrected_151055z_for_15055z() -> None:
    """Detect-only: truncated message must not invent ``151055Z`` as a fix."""
    msg = incomplete_issue_time_message("15055Z", kind="truncated")
    assert "15055Z" in msg
    assert "151055Z" not in msg
