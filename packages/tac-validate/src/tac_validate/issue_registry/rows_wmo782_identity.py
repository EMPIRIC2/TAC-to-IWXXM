"""Issues from WMO-No. 782 about the first groups, COR, NIL, AUTO and missing digits."""

from __future__ import annotations

from tac_validate.issue_registry.spec import IssueSpec, row

WMO782_IDENTITY_ISSUES: tuple[IssueSpec, ...] = (
    row(
        "AUTO_MISPLACED",
        "error",
        "{product} places AUTO outside the accepted identification slot after the code name and date/time group, or combines AUTO with NIL.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "modifier",
        ),
    ),
    row(
        "COR_MISPLACED",
        "error",
        "{product} places COR outside the accepted identification slot after the code name (and before CCCC / YYGGggZ as required).",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "modifier",
        ),
    ),
    row(
        "FIRST_GROUPS_FORMAT",
        "warning",
        "{product} identification groups do not match an accepted METAR/SPECI ± COR/AUTO/NIL and CCCC YYGGggZ shape.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "order",
        ),
    ),
    row(
        "MISSING_MANDATORY_DIGIT_AS_SOLIDUS",
        "warning",
        "{product} uses solidus (/) for a temporarily missing or incorrect mandatory digit. For non-AUTO reports this is a warning until the element is restored.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "parse",
        ),
    ),
    row(
        "NIL_AUTO_CONFLICT",
        "error",
        "{product} includes both NIL and AUTO; a missing report cannot be a fully automated observation.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "modifier",
        ),
    ),
    row(
        "NIL_MISPLACED",
        "error",
        "{product} places NIL outside the accepted identification slot, or combines NIL with AUTO or meteorological body groups incorrectly.",
        tags=(
            "metar",
            "speci",
            "wmo782",
            "nil",
        ),
    ),
)
