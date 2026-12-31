"""Find the cloud groups of a report and check their form, also NSC beside a cloud layer."""

from __future__ import annotations

from tac_validate.models import Issue
from tac_validate.product_checks.issues import build_issue
from tac_validate.product_checks.patterns import (
    CLOUD_LIKE,
    CLOUD_OK,
    CLOUD_START,
    LAYER_CLOUD_TOKEN,
    METAR_SPECI_SKIP,
    QNH_GROUP,
    RVR,
    TAF_FM,
    TAF_PROB,
    TEMP,
    VIS_BAD,
    VIS_OK,
    WIND,
    WX_TOKEN_SHAPE,
)
from tac_validate.product_checks.tokens import token_index, token_span_in_core
from tac_validate.product_checks.weather_tokens import is_valid_weather_token


def is_valid_cloud_token(token: str) -> bool:
    """Return whether the token has a correct cloud or vertical visibility form.

    Examples
    --------
    >>> is_valid_cloud_token('BKN020CB')
    True
    >>> is_valid_cloud_token('BKN20')
    False
    """
    return bool(CLOUD_OK.fullmatch(token))


def cloud_candidate_tokens(tokens: list[str]) -> list[tuple[int, str]]:
    """Return (index, token) pairs that look like cloud groups after wind.

    Parameters
    ----------
    tokens : list[str]
        TAC body tokens.

    Returns
    -------
    list[tuple[int, str]]
        Candidate cloud token indexes and values.

    Examples
    --------
    >>> cloud_candidate_tokens(['KJFK', '18008KT', '9999', 'SCT040', '22/18'])
    [(3, 'SCT040')]
    """
    wind_i = token_index(tokens, WIND)
    if wind_i is None:
        return []
    candidates: list[tuple[int, str]] = []
    for i, tok in enumerate(tokens[wind_i + 1 :], start=wind_i + 1):
        if TEMP.fullmatch(tok) or QNH_GROUP.fullmatch(tok) or tok == "RMK":
            break
        if tok in METAR_SPECI_SKIP or RVR.match(tok):
            continue
        if WIND.fullmatch(tok) or VIS_OK.fullmatch(tok) or VIS_BAD.fullmatch(tok):
            continue
        if WX_TOKEN_SHAPE.fullmatch(tok) and is_valid_weather_token(tok):
            continue
        if CLOUD_LIKE.match(tok) or CLOUD_START.match(tok):
            candidates.append((i, tok))
    return candidates


def _forecast_or_obs_segments(tokens: list[str]) -> list[list[str]]:
    """Split the tokens at each change group."""
    segments: list[list[str]] = []
    current: list[str] = []
    for tok in tokens:
        # INTER is an AU change-group opener (FAQ §14.3 exclusivity is same-group only).
        if tok in {"TEMPO", "BECMG", "NOSIG", "INTER"} or TAF_FM.fullmatch(tok) or TAF_PROB.fullmatch(tok):
            if current:
                segments.append(current)
            current = [tok]
        else:
            current.append(tok)
    if current:
        segments.append(current)
    return segments


def emit_nsc_layer_exclusivity(
    issues: list[Issue],
    *,
    product: str,
    tokens: list[str],
    core: str,
    body_start: int,
    body_end: int,
) -> None:
    """Add an issue when NSC stands beside a cloud layer in the same group.

    Examples
    --------
    >>> issues = []
    >>> emit_nsc_layer_exclusivity(issues, product='TAF', tokens=['NSC', 'BKN020'], core='NSC BKN020', body_start=0, body_end=10)
    >>> [issue.code for issue in issues]
    ['NSC_WITH_CLOUD_LAYERS']
    """
    for segment in _forecast_or_obs_segments(tokens):
        if "NSC" not in segment:
            continue
        layer = next((t for t in segment if LAYER_CLOUD_TOKEN.fullmatch(t)), None)
        if layer is None:
            continue
        span = token_span_in_core(core, "NSC", body_start)
        if span is None:
            start, end = body_start, body_end
        else:
            start, end = span
        issues.append(
            build_issue(
                "NSC_WITH_CLOUD_LAYERS",
                f"{product} NSC with FEW/SCT/BKN/OVC in same group - FAQ §14.3 exclusivity",
                start=start,
                end=end,
                location="cloud",
            )
        )
        break
