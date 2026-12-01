"""Product rules - taf."""
# ruff: noqa: F403, F405
# pyright: reportWildcardImportFromLibrary=false, reportUnusedFunction=false
# pyright: reportWildcardImportFromLibrary=false, reportConstantRedefinition=false, reportUnknownVariableType=false, reportUnknownParameterType=false, reportUnknownArgumentType=false, reportInvalidTypeForm=false, reportUnusedImport=false, reportPrivateUsage=false, reportGeneralTypeIssues=false

from __future__ import annotations

import re

from tac_validate.models import Issue
from tac_validate.product_rules_pkg._common import *
from tac_validate.product_rules_pkg.taf.core import *
from tac_validate.station_scoped_policy import accepts_end_tx_tn
from tac_validate.taf_amd import amd_modifier_present
from tac_validate.taf_prob import ProbGroupKind, classify_probability_group


def _check_taf_change_groups(
    issues: list[Issue],
    *,
    tokens: list[str],
    product: str,
    core: str,
    body_start: int,
    body_end: int,
) -> None:
    """
    Internal helper ``_check_taf_change_groups``.

    Parameters
    ----------
    issues : object
        Argument ``issues``.
    tokens : object
        Argument ``tokens``.
    product : object
        Argument ``product``.
    core : object
        Argument ``core``.
    body_start : object
        Argument ``body_start``.
    body_end : object
        Argument ``body_end``.
    """
    fm_tok = next((t for t in tokens if _TAF_FM.fullmatch(t)), None)
    if fm_tok is not None:
        _emit_token_info(
            issues,
            code="FM_PRESENT",
            message=f"{product} FM change group present - research T2",
            core=core,
            body_start=body_start,
            body_end=body_end,
            token=fm_tok,
        )
    if "BECMG" in tokens:
        _emit_token_info(
            issues,
            code="BECMG_PRESENT",
            message=f"{product} BECMG change group present - research T2",
            core=core,
            body_start=body_start,
            body_end=body_end,
            token="BECMG",
        )
    if "TEMPO" in tokens:
        _emit_token_info(
            issues,
            code="TEMPO_PRESENT",
            message=f"{product} TEMPO change group present - research T2",
            core=core,
            body_start=body_start,
            body_end=body_end,
            token="TEMPO",
        )

    _check_missing_change_periods(
        issues,
        tokens=tokens,
        product=product,
        core=core,
        body_start=body_start,
        body_end=body_end,
    )
    _check_empty_change_groups(
        issues,
        tokens=tokens,
        product=product,
        core=core,
        body_start=body_start,
        body_end=body_end,
    )

    tl_tok = next((t for t in tokens if _TAF_TL.fullmatch(t)), None)
    if tl_tok is not None:
        _emit_token_info(
            issues,
            code="TL_PRESENT",
            message=f"{product} TL time group present - research T2",
            core=core,
            body_start=body_start,
            body_end=body_end,
            token=tl_tok,
        )
    at_tok = next((t for t in tokens if _TAF_AT.fullmatch(t)), None)
    if at_tok is not None:
        _emit_token_info(
            issues,
            code="AT_PRESENT",
            message=f"{product} AT time group present - research T2",
            core=core,
            body_start=body_start,
            body_end=body_end,
            token=at_tok,
        )

    for i, tok in enumerate(tokens):
        m = _TAF_PROB.fullmatch(tok)
        if m is None:
            continue
        kind = classify_probability_group(tokens, i)
        # Standalone PROB+period and INTER are valid Annex 3 / national forms —
        # emit PROB_PRESENT info only (do not emit PROB_PERIOD_WITHOUT_TEMPO).
        if kind in {
            ProbGroupKind.TEMPO_OK,
            ProbGroupKind.PERIOD_WITHOUT_TEMPO,
            ProbGroupKind.INTER,
        }:
            _emit_token_info(
                issues,
                code="PROB_PRESENT",
                message=f"{product} PROB30/40 change group present - research T2",
                core=core,
                body_start=body_start,
                body_end=body_end,
                token=tok,
            )
        elif kind == ProbGroupKind.MISSING_PERIOD:
            _emit_token_info(
                issues,
                code="MISSING_CHANGE_PERIOD",
                message=(
                    f"{product} change indicator after {tok} is missing the time period "
                    "(ddhh/ddhh) - App 5 / Table A5-1"
                ),
                core=core,
                body_start=body_start,
                body_end=body_end,
                token=tok,
            )
        else:
            _emit_token_info(
                issues,
                code="INVALID_PROB",
                message=(f"{product} invalid PROB (only 30|40; must not qualify BECMG/FM) - App 5 §1.4 / research T2"),
                core=core,
                body_start=body_start,
                body_end=body_end,
                token=tok,
            )


_PERIOD = re.compile(r"^\d{4}/\d{4}$")
_CHANGE_OPENERS = frozenset({"TEMPO", "EMPO", "BECMG", "INTER"})


def _is_change_opener(token: str) -> bool:
    """
    Return whether ``token`` opens a TAF change group.

    Parameters
    ----------
    token : str
        One TAC token.

    Returns
    -------
    bool
        True for TEMPO/EMPO/BECMG/INTER, FM*, or PROB*.
    """
    return token in _CHANGE_OPENERS or _TAF_FM.fullmatch(token) is not None or _TAF_PROB.fullmatch(token) is not None


def _has_change_time(token: str) -> bool:
    """
    Return whether ``token`` is a valid change-group time (period, AT, or TL).

    App 5 / Table A5-1 allows ``ddhh/ddhh`` and the ``AT`` / ``TL`` qualifiers
    after BECMG (and related change indicators).

    Parameters
    ----------
    token : str
        One TAC token after a change opener.

    Returns
    -------
    bool
        True when the token is ``ddhh/ddhh``, ``AT*``, or ``TL*``.
    """
    return (
        _PERIOD.fullmatch(token) is not None
        or _TAF_AT.fullmatch(token) is not None
        or _TAF_TL.fullmatch(token) is not None
    )


def _check_missing_change_periods(
    issues: list[Issue],
    *,
    tokens: list[str],
    product: str,
    core: str,
    body_start: int,
    body_end: int,
) -> None:
    """
    Emit MISSING_CHANGE_PERIOD for TEMPO/BECMG/INTER without period/AT/TL.

    Parameters
    ----------
    issues : list[Issue]
        Mutable issue list.
    tokens : list[str]
        Body tokens.
    product : str
        Product label for messages.
    core : str
        Core TAC text for spans.
    body_start : int
        Body start offset.
    body_end : int
        Body end offset.
    """
    i = 0
    while i < len(tokens):
        tok = tokens[i]
        if tok in _CHANGE_OPENERS:
            # PROB TEMPO / PROB BECMG handled via classify_probability_group.
            if i > 0 and _TAF_PROB.fullmatch(tokens[i - 1]) is not None:
                i += 1
                continue
            nxt = tokens[i + 1] if i + 1 < len(tokens) else ""
            if not _has_change_time(nxt):
                _emit_token_info(
                    issues,
                    code="MISSING_CHANGE_PERIOD",
                    message=(f"{product} {tok} is missing the time period (ddhh/ddhh) - App 5 / Table A5-1"),
                    core=core,
                    body_start=body_start,
                    body_end=body_end,
                    token=tok,
                )
        i += 1


def _empty_change_body_start(tokens: list[str], i: int) -> tuple[int, str] | None:
    """
    Return ``(body_index, marker)`` when token ``i`` opens a timed change group.

    Parameters
    ----------
    tokens : list[str]
        Body tokens.
    i : int
        Index of a candidate change opener.

    Returns
    -------
    tuple[int, str] | None
        Body start index and marker token, or ``None`` when this index is not a
        timed empty-group candidate.
    """
    tok = tokens[i]
    if tok in _CHANGE_OPENERS:
        if i > 0 and _TAF_PROB.fullmatch(tokens[i - 1]) is not None:
            return None
        if i + 1 < len(tokens) and _has_change_time(tokens[i + 1]):
            return i + 2, tok
        return None
    if _TAF_FM.fullmatch(tok) is not None:
        return i + 1, tok
    if _TAF_PROB.fullmatch(tok) is not None:
        kind = classify_probability_group(tokens, i)
        if kind == ProbGroupKind.TEMPO_OK:
            return i + 3, tokens[i + 1]
        if kind == ProbGroupKind.INTER:
            return i + 3, "INTER"
    return None


def _check_empty_change_groups(
    issues: list[Issue],
    *,
    tokens: list[str],
    product: str,
    core: str,
    body_start: int,
    body_end: int,
) -> None:
    """
    Emit EMPTY_CHANGE_GROUP when a change opener has a period but no conditions.

    Parameters
    ----------
    issues : list[Issue]
        Mutable issue list.
    tokens : list[str]
        Body tokens.
    product : str
        Product label for messages.
    core : str
        Core TAC text for spans.
    body_start : int
        Body start offset.
    body_end : int
        Body end offset.
    """
    i = 0
    while i < len(tokens):
        started = _empty_change_body_start(tokens, i)
        if started is None:
            i += 1
            continue
        body_index, marker = started
        conditions: list[str] = []
        j = body_index
        while j < len(tokens) and not _is_change_opener(tokens[j]):
            conditions.append(tokens[j])
            j += 1
        if not conditions:
            _emit_token_info(
                issues,
                code="EMPTY_CHANGE_GROUP",
                message=(f"{product} {marker} change group states no forecast conditions - App 5 / Table A5-1"),
                core=core,
                body_start=body_start,
                body_end=body_end,
                token=marker,
            )
        i = max(j, i + 1)


__all__ = [
    "Issue",
    "ProbGroupKind",
    "_check_taf_change_groups",
    "accepts_end_tx_tn",
    "amd_modifier_present",
    "classify_probability_group",
]
