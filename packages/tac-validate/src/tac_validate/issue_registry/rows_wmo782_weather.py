"""Issues from WMO-No. 782 about present and recent weather."""

from __future__ import annotations

from tac_validate.issue_registry.spec import IssueSpec, row

WMO782_WEATHER_ISSUES: tuple[IssueSpec, ...] = (
    row(
        "PRECIP_INTENSITY_VIS_PLAUSIBILITY",
        "warning",
        "{product} Precipitation intensity inconsistent with visibility band in handbook table",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "visibility",
        ),
    ),
    row(
        "RECENT_WEATHER_LIMITS",
        "warning",
        "{product} recent weather REw'w' does not meet accepted Code table 4678 recent-weather limits.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "weather",
        ),
    ),
    row(
        "RECENT_WEATHER_NO_INTENSITY",
        "error",
        "{product} REw'w' includes - + or VC",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "weather",
        ),
    ),
    row(
        "REUP_REQUIRES_AUTO",
        "warning",
        "{product} includes REUP without AUTO; unknown precipitation recent weather is an automated-system form.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "modifier",
        ),
    ),
    row(
        "WEATHER_AUTO_UP_OR_SH",
        "warning",
        "{product} AUTO present-weather uses UP or SH forms that require automated-system rules.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "weather",
        ),
    ),
    row(
        "WEATHER_BR_VIS_BAND",
        "warning",
        "{product} BR outside 1000-5000 m band",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "visibility",
        ),
    ),
    row(
        "WEATHER_DESCRIPTOR_PAIRING",
        "error",
        "{product} MI/BC/PR not paired with FG only, or DR/BL not with DU/SA/SN",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "weather",
        ),
    ),
    row(
        "WEATHER_FG_VIS_THRESHOLD",
        "warning",
        "{product} FG with prevailing visibility at or above 1000 m",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "visibility",
        ),
    ),
    row(
        "WEATHER_FZ_REQUIRES_SUBZERO",
        "warning",
        "{product} FZFG/FZDZ/FZRA without sub-zero temperature evidence",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "weather",
        ),
    ),
    row(
        "WEATHER_SHPL_FORBIDDEN",
        "error",
        "{product} includes SHPL, which is not an accepted present-weather combination.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "weather",
        ),
    ),
    row(
        "WEATHER_SQ_MIN_SPEED",
        "warning",
        "{product} SQ with mean wind under 22 kt",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "weather",
        ),
    ),
    row(
        "WEATHER_VC_COMBINATION",
        "error",
        "{product} VC with intensity or with a phenomenon not allowed in vicinity",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "weather",
        ),
    ),
    row(
        "WEATHER_VIS_OBSCURATION_THRESHOLD",
        "warning",
        "{product} visibility below 5 000 m should include an obscuration or weather cause; encoded 5000 without FU/HZ/DU/SA/BR can be valid when observed visibility was 5 001-5 999 m.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "visibility",
        ),
    ),
    row(
        "WX_COLUMN_SEQUENCE",
        "error",
        "{product} w'w' violates intensity-descriptor-phenomenon column order",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "weather",
        ),
    ),
)
