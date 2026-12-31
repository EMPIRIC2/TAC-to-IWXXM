"""Issues from WMO-No. 782 about cloud, temperature and QNH."""

from __future__ import annotations

from tac_validate.issue_registry.spec import IssueSpec, row

WMO782_CLOUD_TEMP_QNH_ISSUES: tuple[IssueSpec, ...] = (
    row(
        "CLOUD_COMMON_BASE_CB_TCU",
        "warning",
        "{product} should merge CB and TCU that share a common base into one cloud group when required.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "cloud",
        ),
    ),
    row(
        "CLOUD_HEIGHT_NOT_ASCENDING",
        "warning",
        "{product} cloud layer heights are not in ascending order.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "cloud",
        ),
    ),
    row(
        "CLOUD_LAYER_COUNT_EXCEEDED",
        "warning",
        "{product} reports more than three cloud groups without a CB/TCU fourth-layer exemption.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "cloud",
        ),
    ),
    row(
        "CLOUD_TYPE_SUFFIX_ONLY_CB_TCU",
        "error",
        "{product} Cloud type suffix outside CB TCU or AUTO ///",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "cloud",
        ),
    ),
    row(
        "NCD_REQUIRES_AUTO",
        "error",
        "{product} NCD without AUTO",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "modifier",
        ),
    ),
    row(
        "QNH_MISSING_AS_SOLIDUS",
        "warning",
        "{product} encodes missing QNH as Q//// when pressure is temporarily missing or incorrect.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "pressure",
        ),
    ),
    row(
        "QNH_PREFIX_UNIT_MISMATCH",
        "error",
        "{product} Q with inHg-like digits or A with hPa-like digits",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "pressure",
        ),
    ),
    row(
        "TEMP_DEWPOINT_INVERSION",
        "warning",
        "{product} dew-point temperature is higher than air temperature (Td must be less than or equal to T).",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "temperature",
        ),
    ),
    row(
        "VV_EXCLUDES_CLOUD_LAYERS",
        "error",
        "{product} VV group mixed with cloud layers NSC NCD or CAVOK",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "cloud",
        ),
    ),
)
