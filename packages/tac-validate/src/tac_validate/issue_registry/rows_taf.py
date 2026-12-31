"""Issues of TAF times, change groups and TX/TN, with the thunderstorm and VCSH notes that METAR shares."""

from __future__ import annotations

from tac_validate.issue_registry.spec import IssueSpec, row

TAF_ISSUES: tuple[IssueSpec, ...] = (
    row(
        "MISSING_ISSUE_TIME",
        "error",
        "This TAF is missing the issue time (ddhhmmZ). Add the issue time.",
        product="taf",
        tags=("time", "taf"),
    ),
    row(
        "INCOMPLETE_ISSUE_TIME",
        "error",
        "This TAF issue time {token!r} is incomplete. Use ddhhmmZ (six digits plus Z). Conversion will not invent the missing digit.",
        product="taf",
        tags=("time", "taf"),
    ),
    row(
        "INFERRED_TAC_MONTH",
        "info",
        "TAC day-of-month stamps carry no month or year. Conversion infers them "
        "from bulletin_date (API default: current UTC date). When the TAC day "
        "would fall after that as-of date in the same month, conversion uses the "
        "previous month (and the previous year when wrapping from January) so "
        "issue and observation times are never in the future. Pass examples: "
        "as_of 2026-12-15 + day 08 → 2026-12-08; as_of 2026-12-01 + day 08 → "
        "2026-11-08; as_of 2026-01-01 + day 31 → 2025-12-31. Fail / keep: day 31 "
        "in a 30-day previous month is IMPOSSIBLE_TAC_DAY; full ISO issue times "
        "already on the IR and bare YYYY-MM example pins are not rewritten.",
        tags=("time", "bulletin", "metar", "speci", "taf", "sigmet", "airmet"),
    ),
    row(
        "MISSING_VALIDITY",
        "error",
        "This TAF is missing the validity period (ddhh/ddhh). Add the validity period.",
        product="taf",
        tags=("validity", "taf"),
    ),
    row(
        "INVALID_CNL_SHAPE",
        "error",
        "This TAF CNL must end the message. Remove content after CNL.",
        product="taf",
        tags=("cnl", "taf"),
    ),
    row(
        "FM_PRESENT",
        "info",
        "This {product} includes an FM (from) change group. Conversion can continue.",
        product="taf",
        tags=("change", "taf", "fm"),
    ),
    row(
        "BECMG_PRESENT",
        "info",
        "This {product} includes a BECMG (becoming) change group. Conversion can continue.",
        product="taf",
        tags=("change", "taf", "becmg"),
    ),
    row(
        "PROB_PRESENT",
        "info",
        "This {product} includes a PROB30 or PROB40 probability group. Conversion can continue.",
        product="taf",
        tags=("change", "taf", "prob"),
    ),
    row(
        "TL_PRESENT",
        "info",
        "This {product} includes a TL (until) time qualifier. Conversion can continue.",
        product="taf",
        tags=("change", "taf", "tl"),
    ),
    row(
        "AT_PRESENT",
        "info",
        "This {product} includes an AT time qualifier. Conversion can continue.",
        product="taf",
        tags=("change", "taf", "at"),
    ),
    # Catalog stubs + TAF emitter codes (lint uses MISSING_CHANGE_PERIOD / EMPTY_CHANGE_GROUP).
    row(
        "CHANGE_GROUP_MISSING_PERIOD",
        "error",
        "This {product} change indicator ({token}) is missing its time period. Add ddhh/ddhh after TEMPO or BECMG, or FMddhhmm after FM.",
        tags=("change", "taf", "tempo", "becmg", "fm", "cmo-testlog"),
    ),
    row(
        "CHANGE_GROUP_EMPTY",
        "warning",
        "This {product} change group ({token}) has no forecast elements after the time period. Add at least one changed condition, or remove the empty group.",
        tags=("change", "taf", "tempo", "becmg", "cmo-testlog"),
    ),
    row(
        "MISSING_CHANGE_PERIOD",
        "error",
        "This {product} change indicator is missing the time period (ddhh/ddhh). Add the period after TEMPO, BECMG, or INTER.",
        product="taf",
        tags=("change", "taf", "period"),
    ),
    row(
        "EMPTY_CHANGE_GROUP",
        "error",
        "This {product} change group (TEMPO, BECMG, FM, or INTER) states no forecast conditions. Add wind, visibility, weather, and/or cloud after the period.",
        product="taf",
        tags=("change", "taf", "conditions"),
    ),
    row(
        "TS_WITHOUT_CB",
        "warning",
        "This {product} reports thunderstorm (TS) without a CB cloud group in the same forecast or observation segment. Add CB (or VVhhh / AUTO ///) when thunderstorm is coded.",
        tags=("weather", "cloud", "taf", "metar", "speci", "wmo782", "cmo-testlog"),
    ),
    row(
        "VCSH_PRESENT",
        "info",
        "This {product} includes VCSH (showers in the vicinity). VCSH is a valid Code table 4678 weather group. Conversion can continue.",
        tags=("weather", "metar", "speci", "cmo-testlog", "vcsh"),
    ),
    row(
        "INVALID_PROB",
        "error",
        "This {product} has an invalid PROB group. Use only PROB30 or PROB40, and do not qualify BECMG or FM with PROB.",
        product="taf",
        tags=("change", "taf", "prob"),
    ),
    row(
        "PROB_PERIOD_WITHOUT_TEMPO",
        "info",
        "This {product} has a standalone PROB30/40 period. Annex 3 allows that form; engines emit PROB_PRESENT for awareness. True defects stay INVALID_PROB.",
        product="taf",
        tags=("change", "taf", "prob"),
    ),
    row(
        "TX_TN_PRESENT",
        "info",
        "This {product} includes TX/TN temperature forecasts on the base forecast. Conversion can continue.",
        product="taf",
        tags=("temperature", "taf"),
    ),
    row(
        "INVALID_TX_TN",
        "error",
        "This {product} places TX/TN outside the base forecast. Move TX/TN to the base forecast only.",
        product="taf",
        tags=("temperature", "taf"),
    ),
)
