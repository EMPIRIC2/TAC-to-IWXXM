"""TREND forecast, national remarks, and sea-surface checks (WMO-No. 782)."""

from __future__ import annotations

import re

from tac_validate.models import Issue
from tac_validate.product_checks.issues import add_token_issue, build_issue
from tac_validate.product_checks.patterns import WIND_DIR_VAR, WIND_PARSE
from tac_validate.product_checks.wmo782.group_values import CLOUD_LAYER, CLOUD_SOLIDUS, FM6, SEA_W, TEMP_PAIR


def check_trend_remarks(
    obs: list[str],
    trend: list[str],
    body: list[str],
    *,
    product: str,
    core: str,
    body_start: int,
    body_end: int,
) -> list[Issue]:
    """Check the trend, note a national remark, and check the sea surface group.

    Examples
    --------
    >>> report = 'METAR 9999 NOSIG BECMG 2000'
    >>> [issue.code for issue in check_trend_remarks(["9999"], ["NOSIG", "BECMG", "2000"], report.split(), product="METAR", core=report, body_start=0, body_end=27)]
    ['TREND_NOSIG_EXCLUSIVITY']
    """
    issues: list[Issue] = []

    if "RMK" in body:
        add_token_issue(
            issues,
            code="NATIONAL_RMK_NOT_INTERNATIONAL",
            message=f"{product} includes a national RMK section that should not be disseminated internationally",
            core=core,
            token="RMK",
            body_start=body_start,
            body_end=body_end,
            location="remark",
        )

    if "NSW" in obs:
        add_token_issue(
            issues,
            code="TREND_NSW_ONLY_IN_CHANGE",
            message=f"{product} NSW is only allowed inside TREND change groups",
            core=core,
            token="NSW",
            body_start=body_start,
            body_end=body_end,
            location="trend",
        )

    if trend:
        if "NOSIG" in trend and any(t in trend for t in ("BECMG", "TEMPO")):
            add_token_issue(
                issues,
                code="TREND_NOSIG_EXCLUSIVITY",
                message=f"{product} NOSIG with BECMG TEMPO or trend elements",
                core=core,
                token="NOSIG",
                body_start=body_start,
                body_end=body_end,
                location="trend",
            )
        prob = next((t for t in trend if t.startswith("PROB")), None)
        if prob:
            add_token_issue(
                issues,
                code="TREND_PROB_FORBIDDEN",
                message=f"{product} TREND forecast must not use PROB",
                core=core,
                token=prob,
                body_start=body_start,
                body_end=body_end,
                location="trend",
            )
        for tok in trend:
            if FM6.fullmatch(tok):
                add_token_issue(
                    issues,
                    code="TREND_FM_FORMAT",
                    message=f"{product} TREND FM time must be four-digit FMGGgg, not TAF FMYYGGgg",
                    core=core,
                    token=tok,
                    body_start=body_start,
                    body_end=body_end,
                    location="trend",
                )
            if WIND_DIR_VAR.fullmatch(tok):
                add_token_issue(
                    issues,
                    code="TREND_WIND_V_GROUP_FORBIDDEN",
                    message=f"{product} TREND wind must not include a directional variation V-group",
                    core=core,
                    token=tok,
                    body_start=body_start,
                    body_end=body_end,
                    location="trend",
                )
            if tok == "NCD" or CLOUD_SOLIDUS.fullmatch(tok):
                add_token_issue(
                    issues,
                    code="TREND_NCD_OR_SOLIDUS_FORBIDDEN",
                    message=f"{product} TREND must not use NCD or cloud solidus forms",
                    core=core,
                    token=tok,
                    body_start=body_start,
                    body_end=body_end,
                    location="trend",
                )
        body_units = {m.group("unit") for t in obs if (m := WIND_PARSE.fullmatch(t))}
        trend_units = {m.group("unit") for t in trend if (m := WIND_PARSE.fullmatch(t))}
        if body_units and trend_units and body_units != trend_units:
            issues.append(
                build_issue(
                    "TREND_UNIT_MISMATCH",
                    f"{product} TREND wind or visibility units must match the parent METAR/SPECI body",
                    start=body_start,
                    end=body_end,
                    location="trend",
                )
            )
        body_layers = [t for t in obs if CLOUD_LAYER.fullmatch(t)]
        trend_layers = [t for t in trend if CLOUD_LAYER.fullmatch(t)]
        if trend_layers and body_layers and len(trend_layers) < len(body_layers):
            add_token_issue(
                issues,
                code="TREND_CLOUD_LAYERS_INCOMPLETE",
                message=f"{product} TREND that changes cloud must repeat all cloud layers",
                core=core,
                token=trend_layers[0],
                body_start=body_start,
                body_end=body_end,
                location="trend",
            )

    for tok in obs:
        if (
            tok.startswith("W")
            and "/" in tok
            and not tok.startswith("WS")
            and not TEMP_PAIR.fullmatch(tok)
            and re.match(r"^W\d{2}/", tok)
            and not SEA_W.fullmatch(tok)
        ):
            add_token_issue(
                issues,
                code="SEA_SURFACE_GROUP_FORMAT",
                message=f"{product} WTsTs paired incorrectly with S' vs HHsHsHs",
                core=core,
                token=tok,
                body_start=body_start,
                body_end=body_end,
                location="supplementary",
            )
    return issues
