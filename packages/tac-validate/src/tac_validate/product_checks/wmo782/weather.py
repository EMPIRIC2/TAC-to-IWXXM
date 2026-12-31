"""Present-weather and recent-weather combination checks (WMO-No. 782)."""

from __future__ import annotations

import re

from tac_validate.models import Issue
from tac_validate.product_checks.issues import add_token_issue
from tac_validate.product_checks.patterns import VIS_METERS, WIND_PARSE, WX_SIGNIFICANT
from tac_validate.product_checks.wmo782.group_values import RECENT, TEMP_PAIR, WX_TRAILING_INTENSITY, parse_temp_c
from tac_validate.product_checks.wmo782.thunderstorm_cloud import check_ts_requires_cb


def _wx_tokens(obs: list[str]) -> list[str]:
    """Return the tokens that have the form of present weather."""
    return [
        tok
        for tok in obs
        if (
            WX_SIGNIFICANT.fullmatch(tok)
            or tok in {"SHPL", "//"}
            or tok.startswith("VC")
            or "SHPL" in tok
            or WX_TRAILING_INTENSITY.fullmatch(tok)
        )
    ]


def check_weather(
    obs: list[str],
    *,
    product: str,
    core: str,
    body_start: int,
    body_end: int,
    is_auto: bool,
) -> list[Issue]:
    """Check how weather goes with visibility, temperature, wind and AUTO, and check recent weather.

    Examples
    --------
    >>> report = '18008KT 5000 FG 22/18'
    >>> [issue.code for issue in check_weather(report.split(), product="METAR", core=report, body_start=0, body_end=21, is_auto=False)]
    ['WEATHER_FG_VIS_THRESHOLD']
    """
    issues: list[Issue] = []
    wx_tokens = _wx_tokens(obs)

    for tok in wx_tokens:
        if "SHPL" in tok:
            add_token_issue(
                issues,
                code="WEATHER_SHPL_FORBIDDEN",
                message=f"{product} includes SHPL, which is not an accepted present-weather combination",
                core=core,
                token=tok,
                body_start=body_start,
                body_end=body_end,
                location="weather",
            )
        if re.match(r"^[+-]?VC", tok) and ("+" in tok[2:] or "-" in tok[2:] or re.match(r"^VC[+-]", tok)):
            add_token_issue(
                issues,
                code="WEATHER_VC_COMBINATION",
                message=f"{product} VC with intensity or with a phenomenon not allowed in vicinity",
                core=core,
                token=tok,
                body_start=body_start,
                body_end=body_end,
                location="weather",
            )
        if re.match(r"^[+-]?(?:MI|BC|PR)", tok) and "FG" not in tok:
            add_token_issue(
                issues,
                code="WEATHER_DESCRIPTOR_PAIRING",
                message=f"{product} MI/BC/PR not paired with FG only, or DR/BL not with DU/SA/SN",
                core=core,
                token=tok,
                body_start=body_start,
                body_end=body_end,
                location="weather",
            )
        if re.match(r"^[+-]?(?:DR|BL)", tok) and not any(x in tok for x in ("DU", "SA", "SN")):
            add_token_issue(
                issues,
                code="WEATHER_DESCRIPTOR_PAIRING",
                message=f"{product} MI/BC/PR not paired with FG only, or DR/BL not with DU/SA/SN",
                core=core,
                token=tok,
                body_start=body_start,
                body_end=body_end,
                location="weather",
            )
        if WX_TRAILING_INTENSITY.fullmatch(tok):
            add_token_issue(
                issues,
                code="WX_COLUMN_SEQUENCE",
                message=f"{product} w'w' violates intensity-descriptor-phenomenon column order",
                core=core,
                token=tok,
                body_start=body_start,
                body_end=body_end,
                location="weather",
            )

    vis_m = next((int(t) for t in obs if VIS_METERS.fullmatch(t)), None)
    if vis_m is not None:
        if any(t == "FG" or t.endswith("FG") for t in wx_tokens) and vis_m >= 1000:
            fg = next(t for t in wx_tokens if t == "FG" or t.endswith("FG"))
            add_token_issue(
                issues,
                code="WEATHER_FG_VIS_THRESHOLD",
                message=f"{product} FG with prevailing visibility at or above 1000 m",
                core=core,
                token=fg,
                body_start=body_start,
                body_end=body_end,
                location="weather",
            )
        if any(t == "BR" or t.endswith("BR") for t in wx_tokens) and not (1000 <= vis_m <= 5000):
            br = next(t for t in wx_tokens if t == "BR" or t.endswith("BR"))
            add_token_issue(
                issues,
                code="WEATHER_BR_VIS_BAND",
                message=f"{product} BR outside 1000-5000 m band",
                core=core,
                token=br,
                body_start=body_start,
                body_end=body_end,
                location="weather",
            )
        if vis_m < 5000 and not wx_tokens and "CAVOK" not in obs:
            add_token_issue(
                issues,
                code="WEATHER_VIS_OBSCURATION_THRESHOLD",
                message=f"{product} visibility below 5 000 m should include an obscuration or weather cause",
                core=core,
                token=f"{vis_m:04d}",
                body_start=body_start,
                body_end=body_end,
                location="weather",
            )

    # UP is an automated-system present-weather form; require AUTO.
    up_tok = next((t for t in wx_tokens if t == "UP" or "UP" in t), None)
    if up_tok is not None and not is_auto:
        add_token_issue(
            issues,
            code="WEATHER_AUTO_UP_OR_SH",
            message=f"{product} AUTO present-weather uses UP or SH forms that require automated-system rules",
            core=core,
            token=up_tok,
            body_start=body_start,
            body_end=body_end,
            location="weather",
        )

    temp_tok = next((t for t in obs if TEMP_PAIR.fullmatch(t)), None)
    air_c = None
    if temp_tok:
        left, _right = temp_tok.split("/", 1)
        air_c = parse_temp_c(left)
    fz = next((t for t in wx_tokens if "FZ" in t), None)
    if fz is not None and (air_c is None or air_c >= 0):
        add_token_issue(
            issues,
            code="WEATHER_FZ_REQUIRES_SUBZERO",
            message=f"{product} FZFG/FZDZ/FZRA without sub-zero temperature evidence",
            core=core,
            token=fz,
            body_start=body_start,
            body_end=body_end,
            location="weather",
        )

    mean_kt = None
    for tok in obs:
        parsed = WIND_PARSE.fullmatch(tok)
        if parsed:
            spd = int(parsed.group("spd"))
            unit = parsed.group("unit")
            mean_kt = spd if unit == "KT" else spd * 2
            break
    if any(t == "SQ" or t.endswith("SQ") for t in wx_tokens) and mean_kt is not None and mean_kt < 22:
        add_token_issue(
            issues,
            code="WEATHER_SQ_MIN_SPEED",
            message=f"{product} SQ with mean wind under 22 kt",
            core=core,
            token="SQ",
            body_start=body_start,
            body_end=body_end,
            location="weather",
        )
    heavy = next((t for t in wx_tokens if t.startswith("+")), None)
    if vis_m is not None and vis_m >= 5000 and heavy is not None:
        add_token_issue(
            issues,
            code="PRECIP_INTENSITY_VIS_PLAUSIBILITY",
            message=f"{product} Precipitation intensity inconsistent with visibility band in handbook examples",
            core=core,
            token=heavy,
            body_start=body_start,
            body_end=body_end,
            location="weather",
        )

    for tok in obs:
        rem = RECENT.fullmatch(tok)
        if not rem:
            continue
        body_wx = rem.group("body")
        if any(ch in body_wx for ch in "+-") or body_wx.startswith("VC"):
            add_token_issue(
                issues,
                code="RECENT_WEATHER_NO_INTENSITY",
                message=f"{product} REw'w' includes - + or VC",
                core=core,
                token=tok,
                body_start=body_start,
                body_end=body_end,
                location="recent",
            )
        if body_wx == "UP" and not is_auto:
            add_token_issue(
                issues,
                code="REUP_REQUIRES_AUTO",
                message=f"{product} includes REUP without AUTO",
                core=core,
                token=tok,
                body_start=body_start,
                body_end=body_end,
                location="recent",
            )
        if not re.fullmatch(r"[A-Z]{2,8}", body_wx):
            add_token_issue(
                issues,
                code="RECENT_WEATHER_LIMITS",
                message=f"{product} recent weather REw'w' does not meet accepted recent-weather limits",
                core=core,
                token=tok,
                body_start=body_start,
                body_end=body_end,
                location="recent",
            )

    issues.extend(
        check_ts_requires_cb(
            obs,
            product=product,
            core=core,
            body_start=body_start,
            body_end=body_end,
            is_auto=is_auto,
        )
    )
    return issues
