"""Theme R3 of METAR and SPECI: present and recent weather."""

from __future__ import annotations

from tac_validate import membership
from tac_validate.models import Issue
from tac_validate.product_checks.issues import build_issue, membership_issue
from tac_validate.product_checks.patterns import RECENT_WX
from tac_validate.product_checks.tokens import report_tokens, token_span_in_core
from tac_validate.product_checks.weather_tokens import (
    is_valid_weather_token,
    weather_candidate_tokens,
    weather_in_register,
)

R3_CODES = frozenset({"INVALID_WEATHER", "UNKNOWN_WMO_MEMBERSHIP"})


def r3_weather(tac_text: str, product: str) -> list[Issue]:
    """Check the form of the weather tokens and that WMO lists them.

    Examples
    --------
    >>> [issue.code for issue in r3_weather('METAR KJFK 121255Z 18008KT 10SM ZZWX SCT040 22/18=', 'METAR')]
    ['INVALID_WEATHER']
    """
    start, end, core, tokens = report_tokens(tac_text)
    issues: list[Issue] = []
    for _i, wx_tok in weather_candidate_tokens(tokens):
        span = token_span_in_core(core, wx_tok, start)
        if span is None:
            wx_start, wx_end = start, end
        else:
            wx_start, wx_end = span
        if RECENT_WX.fullmatch(wx_tok):
            if membership.is_member("recent_weather", wx_tok):
                continue
            issues.append(
                membership_issue(
                    product=product,
                    token=wx_tok,
                    family="recent_weather",
                    start=wx_start,
                    end=wx_end,
                    location="weather",
                )
            )
            continue
        if is_valid_weather_token(wx_tok):
            if weather_in_register(wx_tok):
                continue
            issues.append(
                membership_issue(
                    product=product,
                    token=wx_tok,
                    family="present_or_forecast_weather",
                    start=wx_start,
                    end=wx_end,
                    location="weather",
                )
            )
            continue
        issues.append(
            build_issue(
                "INVALID_WEATHER",
                f"{product} invalid present weather token {wx_tok!r} - A3-2 #8 / research R3",
                start=wx_start,
                end=wx_end,
                location="weather",
            )
        )
    return issues


def hatch_r3(tac_text: str, product: str) -> list[Issue]:
    """Run the whole theme from a detector pack.

    Examples
    --------
    >>> [issue.code for issue in hatch_r3('METAR KJFK 121255Z 18008KT 10SM RERA SCT040 22/18=', 'METAR')]
    []
    """
    return r3_weather(tac_text, product)
