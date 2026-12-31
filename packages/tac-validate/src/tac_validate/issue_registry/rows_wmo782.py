"""All issues from WMO-No. 782, in the order of their codes."""

from __future__ import annotations

from tac_validate.issue_registry.rows_wmo782_cavok_rvr_vis import WMO782_CAVOK_RVR_VIS_ISSUES
from tac_validate.issue_registry.rows_wmo782_cloud_temp_qnh import WMO782_CLOUD_TEMP_QNH_ISSUES
from tac_validate.issue_registry.rows_wmo782_identity import WMO782_IDENTITY_ISSUES
from tac_validate.issue_registry.rows_wmo782_trend_remarks import WMO782_TREND_REMARKS_ISSUES
from tac_validate.issue_registry.rows_wmo782_weather import WMO782_WEATHER_ISSUES
from tac_validate.issue_registry.rows_wmo782_wind import WMO782_WIND_ISSUES
from tac_validate.issue_registry.spec import IssueSpec

WMO782_ISSUES: tuple[IssueSpec, ...] = tuple(
    sorted(
        (
            *WMO782_IDENTITY_ISSUES,
            *WMO782_CAVOK_RVR_VIS_ISSUES,
            *WMO782_CLOUD_TEMP_QNH_ISSUES,
            *WMO782_WEATHER_ISSUES,
            *WMO782_WIND_ISSUES,
            *WMO782_TREND_REMARKS_ISSUES,
        ),
        key=lambda issue: issue.code,
    )
)
