"""Issues from WMO-No. 782 about the trend, remarks and the sea surface."""

from __future__ import annotations

from tac_validate.issue_registry.spec import IssueSpec, row

WMO782_TREND_REMARKS_ISSUES: tuple[IssueSpec, ...] = (
    row(
        "NATIONAL_RMK_NOT_INTERNATIONAL",
        "info",
        "{product} includes a national RMK section that should not be disseminated internationally; conversion may omit national remarks when requested.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "remarks",
        ),
    ),
    row(
        "SEA_SURFACE_GROUP_FORMAT",
        "error",
        "{product} WTsTs paired incorrectly with S' vs HHsHsHs",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "sea",
        ),
    ),
    row(
        "TREND_CLOUD_LAYERS_INCOMPLETE",
        "warning",
        "{product} TREND that changes cloud must repeat all cloud layers, not only the changed layer.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "cloud",
        ),
    ),
    row(
        "TREND_FM_FORMAT",
        "error",
        "{product} TREND FM time must be four-digit FMGGgg, not TAF FMYYGGgg.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "trend",
        ),
    ),
    row(
        "TREND_NCD_OR_SOLIDUS_FORBIDDEN",
        "error",
        "{product} TREND must not use NCD or cloud solidus forms reserved for the observation body / AUTO.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "trend",
        ),
    ),
    row(
        "TREND_NOSIG_EXCLUSIVITY",
        "error",
        "{product} NOSIG with BECMG TEMPO or trend elements",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "trend",
        ),
    ),
    row(
        "TREND_NSW_ONLY_IN_CHANGE",
        "error",
        "{product} NSW is only allowed inside TREND change groups, not in the base observation body.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "trend",
        ),
    ),
    row(
        "TREND_PROB_FORBIDDEN",
        "error",
        "{product} TREND forecast must not use PROB; PROB belongs to TAF change groups.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "trend",
        ),
    ),
    row(
        "TREND_UNIT_MISMATCH",
        "error",
        "{product} TREND wind or visibility units must match the parent METAR/SPECI body.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "trend",
        ),
    ),
    row(
        "TREND_WIND_V_GROUP_FORBIDDEN",
        "error",
        "{product} TREND wind must not include a directional variation V-group.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "wind",
        ),
    ),
)
