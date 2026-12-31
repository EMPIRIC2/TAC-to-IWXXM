"""Issues from WMO-No. 782 about CAVOK, RVR and visibility."""

from __future__ import annotations

from tac_validate.issue_registry.spec import IssueSpec, row

WMO782_CAVOK_RVR_VIS_ISSUES: tuple[IssueSpec, ...] = (
    row(
        "AUTO_VISIBILITY_NOT_OBSERVABLE",
        "warning",
        "{product} AUTO report encodes visibility as //// (temporarily missing or incorrect). In AUTO reports, prevailing visibility is the best practicable runway and touchdown indication.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "visibility",
        ),
    ),
    row(
        "CAVOK_CONDITIONS_NOT_MET",
        "warning",
        "{product} includes CAVOK but visibility, cloud of operational significance, or significant weather does not meet all CAVOK conditions at once.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "visibility",
        ),
    ),
    row(
        "CAVOK_EXCLUDES_RVR",
        "error",
        "{product} CAVOK present with RVR groups",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "rvr",
        ),
    ),
    row(
        "CAVOK_NSC_BOUNDARY",
        "warning",
        "{product} uses 9999 with NSC or NCD when CAVOK would replace visibility, weather, and cloud; or uses NSC when CAVOK conditions are met.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "visibility",
        ),
    ),
    row(
        "DIRECTIONAL_VISIBILITY_FORMAT",
        "warning",
        "{product} directional minimum visibility {token!r} should be four digits plus a direction (for example 1400SW) when minimum visibility differs from prevailing and is under 1 500 m or under 50 percent of prevailing.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "visibility",
        ),
    ),
    row(
        "NDV_REQUIRES_AUTO",
        "error",
        "{product} NDV directional-visibility marker without AUTO",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "modifier",
        ),
    ),
    row(
        "RVR_MAX_GROUPS",
        "warning",
        "{product} includes more than four RVR groups; at most four alphanumeric RVR groups are accepted.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "rvr",
        ),
    ),
    row(
        "RVR_MISSING_AS_SOLIDUS",
        "warning",
        "{product} encodes missing RVR digits with solidi (for example R24/////) when RVR is temporarily missing or incorrect.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "rvr",
        ),
    ),
    row(
        "RVR_SCALE_STEP",
        "warning",
        "{product} RVR value does not follow the accepted reporting steps, including P2000 / M lower-bound forms.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "rvr",
        ),
    ),
    row(
        "RVR_TENDENCY_FORMAT",
        "warning",
        "{product} RVR tendency must be U, D, or N when a tendency is reported.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "rvr",
        ),
    ),
    row(
        "VISIBILITY_MISSING_AS_SOLIDUS",
        "warning",
        "{product} encodes missing or temporarily incorrect visibility as //// (or ////SM); non-AUTO use is a solidus warning; AUTO use is expected sensor-unavailable.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "visibility",
        ),
    ),
    row(
        "VISIBILITY_SCALE_STEP",
        "warning",
        "{product} visibility value {token!r} does not follow the reporting scale (50 m below 800 m; 100 m from 800 m to under 5 km; 1 000 m from 5 km to under 10 km; 10 km when 10 km or more).",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "visibility",
        ),
    ),
)
