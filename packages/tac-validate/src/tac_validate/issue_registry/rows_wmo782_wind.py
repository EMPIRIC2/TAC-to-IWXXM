"""Issues from WMO-No. 782 about wind and wind shear."""

from __future__ import annotations

from tac_validate.issue_registry.spec import IssueSpec, row

WMO782_WIND_ISSUES: tuple[IssueSpec, ...] = (
    row(
        "WIND_CALM_MISENCODE",
        "error",
        "{product} calm wind must be 00000KT or 00000MPS; directed calm, calm with gust, or calm with a V-group is not allowed.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "wind",
        ),
    ),
    row(
        "WIND_GUST_BELOW_THRESHOLD",
        "warning",
        "{product} gust is reported when the maximum does not exceed the mean by at least 10 kt (5 m/s).",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "wind",
        ),
    ),
    row(
        "WIND_HIGH_SPEED_P_INDICATOR",
        "error",
        "{product} speeds at or above 100 kt (50 m/s) must use P99KT or P49MPS; wrong P-threshold or unit is not allowed.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "wind",
        ),
    ),
    row(
        "WIND_PHYSICAL_RANGE",
        "warning",
        "{product} wind speed or gust spread is outside the usual physical range for this product (for example hurricane-force mean wind in METAR, or gust far above the mean).",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "wind",
        ),
    ),
    row(
        "WIND_SHEAR_FORMAT",
        "warning",
        "{product} wind shear group should be WS RDRDR or WS ALL RWY.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "wind",
        ),
    ),
    row(
        "WIND_VARIATION_SPAN",
        "error",
        "{product} directional variation group dndndnVdxdxdx requires mean speed at least 3 kt and a direction span of 60 degrees to less than 180 degrees.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "wind",
        ),
    ),
    row(
        "WIND_VRB_MISUSE",
        "error",
        "{product} uses VRB with a directed wind-variation group. VRB is only for light variable wind under 3 kt (1.5 m/s), or for variation of 180° or more when a single direction cannot be given.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "wind",
        ),
    ),
    row(
        "WS_ALL_RWY_EXCLUSIVE",
        "error",
        "{product} WS ALL RWY with individual WS runway groups",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "wind",
        ),
    ),
)
