"""Find the weather groups of a METAR or SPECI and check their form."""

from __future__ import annotations

from tac_validate import membership
from tac_validate.product_checks.patterns import (
    CLOUD_START,
    METAR_SPECI_SKIP,
    QNH_GROUP,
    RVR,
    TEMP,
    VIS_BAD,
    VIS_OK,
    WIND,
    WX_DESCRIPTORS,
    WX_PHENOMENA,
    WX_SPECIAL,
    WX_STANDALONE,
    WX_TOKEN_SHAPE,
)
from tac_validate.product_checks.tokens import token_index


def _consume_wx_descriptors(rest: str) -> str:
    """Drop the descriptors, such as SH and TS, at the start of a weather token."""
    while len(rest) >= 2:
        matched = False
        for desc in WX_DESCRIPTORS:
            if rest.startswith(desc) and len(rest) > len(desc):
                rest = rest[len(desc) :]
                matched = True
                break
        if not matched:
            break
    return rest


def is_valid_weather_token(token: str) -> bool:
    """Return whether ``token`` is accepted present weather under Code table 4678.

    ``VCSH`` (shower(s) in the vicinity) is a stable 4678 / 49-2 member and must
    remain valid on ICAO/WMO baseline profiles. Bare ``SH`` is a descriptor, not a
    standalone phenomenon, so ``VCSH`` is accepted explicitly before descriptor
    stripping would leave an empty remainder.

    Examples
    --------
    >>> is_valid_weather_token('+TSRA')
    True
    >>> is_valid_weather_token('RA+')
    False
    """
    if token in WX_SPECIAL:
        return True
    if not WX_TOKEN_SHAPE.fullmatch(token):
        return False
    rest = token
    if rest and rest[0] in "-+":
        if len(rest) > 1 and rest[1] in "-+":
            return False
        if "VC" in rest:
            return False
        rest = rest[1:]
    if not rest:
        return False
    # Code table 4678 / 49-2: VCSH = Shower(s) in the vicinity (WMO-360 terminology).
    if rest == "VCSH":
        return True
    if rest.endswith(("+", "-")):
        return False
    rest = _consume_wx_descriptors(rest)
    if not rest:
        return False
    if rest in WX_STANDALONE or rest in WX_PHENOMENA:
        return True
    while rest:
        matched = False
        for phen in sorted(WX_PHENOMENA, key=len, reverse=True):
            if rest.startswith(phen):
                rest = rest[len(phen) :]
                matched = True
                break
        if not matched:
            return False
    return True


def weather_candidate_tokens(tokens: list[str]) -> list[tuple[int, str]]:
    """Return the place and text of each token between wind and cloud that has the form of weather.

    Examples
    --------
    >>> weather_candidate_tokens(['KJFK', '18008KT', '9999', '-RA', 'SCT040'])
    [(3, '-RA')]
    """
    wind_i = token_index(tokens, WIND)
    if wind_i is None:
        return []
    candidates: list[tuple[int, str]] = []
    for i, tok in enumerate(tokens[wind_i + 1 :], start=wind_i + 1):
        if CLOUD_START.match(tok) or TEMP.fullmatch(tok) or QNH_GROUP.fullmatch(tok):
            break
        if tok in METAR_SPECI_SKIP or RVR.match(tok):
            continue
        if WIND.fullmatch(tok) or VIS_OK.fullmatch(tok) or VIS_BAD.fullmatch(tok):
            continue
        if WX_TOKEN_SHAPE.fullmatch(tok):
            candidates.append((i, tok))
    return candidates


def weather_in_register(token: str) -> bool:
    """Return whether the WMO registers list the weather token.

    Examples
    --------
    >>> weather_in_register('TSRA')
    True
    """
    if token in {"//"}:
        return True
    return membership.is_member("present_or_forecast_weather", token) or membership.is_member("weather_306_4678", token)
