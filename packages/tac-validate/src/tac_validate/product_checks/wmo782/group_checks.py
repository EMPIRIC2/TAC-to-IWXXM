"""Run the WMO-No. 782 checks of single groups, and of groups that do not go together."""

from __future__ import annotations

from tac_validate.models import Issue
from tac_validate.product_checks.issues import dedupe
from tac_validate.product_checks.wmo782.cavok_rvr_vis import check_cavok_rvr_vis
from tac_validate.product_checks.wmo782.cloud_temp_qnh import check_cloud_temp_qnh
from tac_validate.product_checks.wmo782.group_values import split_obs_trend
from tac_validate.product_checks.wmo782.trend_remarks import check_trend_remarks
from tac_validate.product_checks.wmo782.weather import check_weather
from tac_validate.product_checks.wmo782.wind import check_wind


def check_wmo782_groups(
    tokens: list[str],
    *,
    product: str,
    core: str,
    body_start: int,
    body_end: int,
) -> list[Issue]:
    """Return the issues of the groups, without repeats.

    Examples
    --------
    >>> report = 'METAR KJFK 121255Z 18005KT 9999 NSC'
    >>> [issue.code for issue in check_wmo782_groups(report.split(), product="METAR", core=report, body_start=0, body_end=35)]
    ['CAVOK_NSC_BOUNDARY']
    """
    issues: list[Issue] = []
    is_auto = "AUTO" in tokens
    body = tokens
    if "RMK" in body:
        body = body[: body.index("RMK")]

    obs, trend = split_obs_trend(body)
    issues.extend(
        check_cavok_rvr_vis(
            obs,
            is_auto=is_auto,
            product=product,
            core=core,
            body_start=body_start,
            body_end=body_end,
        )
    )
    issues.extend(
        check_weather(
            obs,
            is_auto=is_auto,
            product=product,
            core=core,
            body_start=body_start,
            body_end=body_end,
        )
    )
    issues.extend(
        check_cloud_temp_qnh(
            obs,
            is_auto=is_auto,
            product=product,
            core=core,
            body_start=body_start,
            body_end=body_end,
        )
    )
    issues.extend(
        check_wind(
            obs,
            product=product,
            core=core,
            body_start=body_start,
            body_end=body_end,
        )
    )
    issues.extend(
        check_trend_remarks(
            obs,
            trend,
            tokens,
            product=product,
            core=core,
            body_start=body_start,
            body_end=body_end,
        )
    )
    return dedupe(issues)
