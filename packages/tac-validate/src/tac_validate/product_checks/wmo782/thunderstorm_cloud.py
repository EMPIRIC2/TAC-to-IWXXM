"""A thunderstorm at the station needs a CB cloud group (WMO-No. 782)."""

from __future__ import annotations

import re

from tac_validate.models import Issue
from tac_validate.product_checks.issues import add_token_issue
from tac_validate.product_checks.patterns import TAF_FM, TAF_PROB
from tac_validate.product_checks.wmo782.group_values import CLOUD_LAYER

_CHANGE_MARKERS = frozenset({"TEMPO", "BECMG", "INTER", "EMPO"})
_VV_TOKEN = re.compile(r"^VV(?:\d{3}|/{3})$")


def _station_ts_token(tok: str) -> bool:
    """True when ``tok`` is at-station thunderstorm weather (not VC* / RE*)."""
    if tok.startswith(("VC", "RE")):
        return False
    body = tok[1:] if tok[:1] in "+-" else tok
    return body == "TS" or body.startswith("TS")


def _segment_has_cb_accompaniment(tokens: list[str], *, is_auto: bool) -> bool:
    """Return True when the segment already satisfies the TS→CB cloud rule."""
    for tok in tokens:
        if _VV_TOKEN.fullmatch(tok):
            return True
        layer = CLOUD_LAYER.fullmatch(tok)
        if layer is not None and layer.group(2) == "CB":
            return True
        # AUTO unobserved convective type (FEW/// / SCT/// …) stands in for CB.
        if is_auto and re.fullmatch(r"(?:FEW|SCT|BKN|OVC)/{3}", tok):
            return True
    return False


def _taf_forecast_segments(tokens: list[str]) -> list[list[str]]:
    """Split TAF tokens into base + change-group bodies for TS/CB pairing."""
    segments: list[list[str]] = []
    current: list[str] = []
    for tok in tokens:
        is_change = tok in _CHANGE_MARKERS or bool(TAF_FM.fullmatch(tok)) or bool(TAF_PROB.fullmatch(tok))
        if is_change and current:
            segments.append(current)
            current = []
        current.append(tok)
    if current:
        segments.append(current)
    return segments


def check_ts_requires_cb(
    tokens: list[str],
    *,
    product: str,
    core: str,
    body_start: int,
    body_end: int,
    is_auto: bool = False,
    split_taf_groups: bool = False,
) -> list[Issue]:
    """Warn when at-station TS lacks CB (WMO-No. 782 §26 / F15/F20).

    Parameters
    ----------
    tokens
        Observation or TAF body tokens (RMK already stripped when applicable).
    product
        Product id.
    core
        Upper-case body text used for span lookup.
    body_start
        Absolute start offset of ``core`` in the TAC string.
    body_end
        Absolute end offset of the body.
    is_auto
        True when AUTO is present (allows /// cloud-type exemption).
    split_taf_groups
        When True, evaluate each TAF change-group segment independently.

    Returns
    -------
    list[Issue]
        Zero or more ``TS_WITHOUT_CB`` warnings with spans on the TS token.

    Examples
    --------
    >>> report = 'TSRA SCT040'
    >>> [issue.code for issue in check_ts_requires_cb(report.split(), product="METAR", core=report, body_start=0, body_end=11)]
    ['TS_WITHOUT_CB']
    """
    issues: list[Issue] = []
    segments = _taf_forecast_segments(tokens) if split_taf_groups else [tokens]
    for segment in segments:
        ts_tok = next((t for t in segment if _station_ts_token(t)), None)
        if ts_tok is None:
            continue
        if _segment_has_cb_accompaniment(segment, is_auto=is_auto):
            continue
        add_token_issue(
            issues,
            code="TS_WITHOUT_CB",
            message=(
                f"{product} reports thunderstorm ({ts_tok}) without a CB cloud group "
                "in the same forecast or observation segment"
            ),
            core=core,
            token=ts_tok,
            body_start=body_start,
            body_end=body_end,
            location="weather",
        )
    return issues
