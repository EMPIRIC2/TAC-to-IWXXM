"""Issues for the short codes of METAR, SPECI and TAF: CAVOK, NSC, NCD, NSW, VV/// and //."""

from __future__ import annotations

from tac_validate.issue_registry.spec import IssueSpec, row

SHORT_CODE_ISSUES: tuple[IssueSpec, ...] = (
    row(
        "CAVOK_PRESENT",
        "info",
        "This {product} includes CAVOK (ceiling and visibility OK). Conversion can continue.",
        tags=("cavok", "metar", "speci", "taf"),
    ),
    row(
        "NSC_PRESENT",
        "info",
        "This {product} includes NSC (no significant cloud). Conversion can continue.",
        tags=("cloud", "metar", "speci", "taf"),
    ),
    row(
        "NSC_WITH_CLOUD_LAYERS",
        "warning",
        "This {product} combines NSC with FEW/SCT/BKN/OVC in the same group (FAQ 14.3 exclusivity). Review before you publish.",
        tags=("cloud", "metar", "speci", "taf"),
    ),
    row(
        "NCD_PRESENT",
        "info",
        "This {product} includes NCD (no cloud detected), often from AUTO stations. Conversion can continue.",
        tags=("cloud", "metar", "speci", "auto"),
    ),
    row(
        "NSW_PRESENT",
        "info",
        "This {product} includes NSW (nil significant weather). Conversion can continue.",
        tags=("weather", "metar", "speci", "taf"),
    ),
    row(
        "VV_OMIT",
        "info",
        "This {product} uses VV///. For this product, omit vertical visibility when there is no nil reason. Conversion can continue.",
        product="taf",
        tags=("cloud", "taf", "vv"),
    ),
    row(
        "VV_NOT_OBSERVABLE",
        "info",
        "This {product} uses VV/// (vertical visibility not observable). Conversion can continue.",
        tags=("cloud", "metar", "speci", "vv"),
    ),
    row(
        "WX_NOT_OBSERVABLE",
        "info",
        "This {product} present weather uses // (phenomena not observable). Conversion can continue.",
        tags=("weather", "metar", "speci"),
    ),
    row(
        "WIND_DIR_VARIATION",
        "info",
        "This {product} includes wind direction variation (dddVddd). Conversion can continue.",
        tags=("wind", "metar", "speci"),
    ),
)
