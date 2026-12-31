"""Issue registry rows (part A)."""

# pyright: reportWildcardImportFromLibrary=false, reportConstantRedefinition=false, reportUnknownVariableType=false, reportUnknownParameterType=false, reportUnknownArgumentType=false, reportInvalidTypeForm=false, reportUnusedImport=false, reportPrivateUsage=false, reportGeneralTypeIssues=false
from __future__ import annotations

from tac_validate.issue_registry.spec import IssueSpec, _row

ISSUES_A: tuple[IssueSpec, ...] = (
    _row(
        "UNKNOWN_PRODUCT",
        "error",
        "Product {product!r} is not supported. Use one of: {expected}.",
        tags=("parse_gate",),
    ),
    _row(
        "EMPTY_TAC",
        "error",
        "The TAC text is empty. Paste or load a report before conversion.",
        tags=("parse_gate", "body"),
    ),
    _row(
        "MISSING_PRODUCT_KEYWORD",
        "error",
        "This {product} must include one of these keywords: {keywords}.",
        tags=("parse_gate", "header"),
    ),
    _row(
        "INVALID_AHL",
        "error",
        "The WMO abbreviated heading is not valid. Correct the heading before conversion.",
        tags=("bulletin", "ahl", "parse_gate"),
    ),
    _row(
        "MISSING_TERMINATOR",
        "info",
        "Bulletin reports should end with '='. Add the terminator before you publish.",
        tags=("terminator", "metar", "speci", "taf"),
    ),
    _row(
        "MISSING_CCCC",
        "error",
        "This {product} is missing the ICAO station location (CCCC). Add the four-letter location.",
        tags=("station", "metar", "speci", "taf", "sigmet", "airmet"),
    ),
    _row(
        "MISSING_OBS_TIME",
        "error",
        "This {product} is missing the observation time (ddhhmmZ). Add the time group.",
        tags=("time", "metar", "speci"),
    ),
    _row(
        "MISSING_DECODE_MATCH",
        "error",
        "This {product} could not be decoded for theme checks. Fix the TAC so decode succeeds.",
        tags=("match", "metar"),
    ),
    _row(
        "PARTIAL_DECODE",
        "warning",
        "Some TAC tokens were not decoded. Conversion can still continue; review residual groups.",
        tags=("decode", "residual"),
    ),
    _row(
        "ODD_FIELD_ORDER",
        "error",
        "{product} groups out of A3-2 order (CCCC -> ddhhmmZ -> wind)",
        tags=("order", "station", "time", "metar", "speci"),
    ),
    _row(
        "MISSING_WIND",
        "error",
        "This {product} is missing the surface wind group. Add the wind group.",
        tags=("wind", "metar", "speci"),
    ),
    _row(
        "MISSING_VISIBILITY",
        "error",
        "This {product} is missing visibility or CAVOK. Add a visibility group or CAVOK.",
        tags=("visibility", "metar", "speci"),
    ),
    _row(
        "INVALID_VISIBILITY",
        "error",
        "This {product} has an invalid visibility token. Use statute miles (SM), meters, kilometres (KM), or CAVOK.",
        tags=("visibility", "metar", "speci"),
    ),
    _row(
        "INVALID_WEATHER",
        "error",
        "This {product} has an invalid present-weather token {token!r}. Correct the weather group.",
        tags=("weather", "metar", "speci"),
    ),
    _row(
        "MISSING_TEMP_DEWPOINT",
        "error",
        "This {product} is missing temperature/dewpoint (tt/td). Add the temperature group.",
        tags=("temperature", "metar", "speci"),
    ),
    _row(
        "DEWPOINT_NOT_OBSERVABLE",
        "info",
        "This {product} shows dewpoint as not observable (tt///). Temperature is present. Conversion can continue.",
        tags=("temperature", "metar", "speci", "auto"),
    ),
    _row(
        "MISSING_QNH",
        "error",
        "This {product} is missing QNH or altimeter (Qnnnn or Annnn). Add the pressure group.",
        tags=("pressure", "metar", "speci"),
    ),
    _row(
        "INVALID_CLOUD_TOKEN",
        "error",
        "This {product} has an invalid cloud or VV token {token!r}. Correct the cloud group.",
        tags=("cloud", "metar", "speci"),
    ),
    _row(
        "CLOUD_CB_OR_TCU",
        "info",
        "This {product} cloud group includes convective type CB or TCU. Conversion can continue.",
        tags=("cloud", "metar", "speci", "cb", "tcu"),
    ),
    _row(
        "CLOUD_TYPE_NOT_OBSERVABLE",
        "info",
        "This {product} cloud group uses /// because convective cloud type was not observed. Conversion can continue.",
        tags=("cloud", "metar", "speci", "auto"),
    ),
    _row(
        "INVALID_REMARK",
        "error",
        "This {product} has a malformed remark group {token!r}. Correct the remark.",
        tags=("remark", "metar", "speci"),
    ),
    _row(
        "MALFORMED_SOURCE_TOKEN",
        "warning",
        "This {product} has a token that looks garbled or mistyped: {token!r}. Review and correct it.",
        tags=("parse_gate", "metar", "speci", "taf", "sigmet"),
    ),
    _row(
        "AUTO_PRESENT",
        "info",
        "This {product} was produced by an automatic station (AUTO). Conversion can continue.",
        tags=("modifier", "metar", "speci"),
    ),
    _row(
        "COR_PRESENT",
        "info",
        "This {product} is a correction (COR). Conversion can continue.",
        tags=("modifier", "metar", "speci", "taf"),
    ),
    _row(
        "AMD_PRESENT",
        "info",
        "This {product} is an amendment (AMD). Conversion can continue.",
        product="taf",
        tags=("modifier", "taf"),
    ),
    _row(
        "NIL_REPORT",
        "info",
        "This {product} is a NIL report (no observation or forecast for the period). Conversion can continue.",
        tags=("nil", "metar", "speci", "taf"),
    ),
    _row(
        "CNL_REPORT",
        "info",
        "This {product} is a cancel (CNL) that withdraws a prior forecast. Conversion can continue.",
        product="taf",
        tags=("cnl", "taf"),
    ),
    _row(
        "INVALID_NIL",
        "error",
        "This {product} is marked NIL but still has body groups. NIL must stand alone. Remove the body content.",
        tags=("nil", "metar", "speci", "taf"),
    ),
    _row(
        "MULTI_REPORT_BULLETIN",
        "info",
        "This {product} bulletin has more than one TAC report. Convert one report at a time.",
        tags=("bulletin", "metar", "speci", "taf", "sigmet", "airmet", "one_report"),
    ),
    _row(
        "NOSIG_PRESENT",
        "info",
        "This {product} includes NOSIG (no significant change expected). Conversion can continue.",
        tags=("trend", "metar", "speci"),
    ),
    _row(
        "TEMPO_PRESENT",
        "info",
        "This {product} includes TEMPO (temporary fluctuations). Conversion can continue.",
        tags=("trend", "change", "metar", "speci", "taf"),
    ),
    _row(
        "RVR_PRESENT",
        "info",
        "This {product} includes runway visual range (RVR) groups. Conversion can continue.",
        tags=("rvr", "metar", "speci"),
    ),
    _row(
        "INVALID_RVR",
        "error",
        "This {product} has an invalid RVR token {token!r}. Correct the RVR group.",
        tags=("rvr", "metar", "speci"),
    ),
    _row(
        "WIND_VRB_OR_GUST",
        "info",
        "This {product} wind group uses variable direction (VRB) and/or a gust. Conversion can continue.",
        tags=("wind", "metar", "speci"),
    ),
    _row(
        "INVALID_WIND",
        "error",
        "This {product} has an invalid wind token {token!r}. Correct the wind group.",
        tags=("wind", "metar", "speci"),
    ),
    _row(
        "MISSING_ISSUE_TIME",
        "error",
        "This TAF is missing the issue time (ddhhmmZ). Add the issue time.",
        product="taf",
        tags=("time", "taf"),
    ),
    _row(
        "INCOMPLETE_ISSUE_TIME",
        "error",
        "This TAF issue time {token!r} is incomplete. Use ddhhmmZ (six digits plus Z). Conversion will not invent the missing digit.",
        product="taf",
        tags=("time", "taf"),
    ),
    _row(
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
    _row(
        "MISSING_VALIDITY",
        "error",
        "This TAF is missing the validity period (ddhh/ddhh). Add the validity period.",
        product="taf",
        tags=("validity", "taf"),
    ),
    _row(
        "INVALID_CNL_SHAPE",
        "error",
        "This TAF CNL must end the message. Remove content after CNL.",
        product="taf",
        tags=("cnl", "taf"),
    ),
    _row(
        "FM_PRESENT",
        "info",
        "This {product} includes an FM (from) change group. Conversion can continue.",
        product="taf",
        tags=("change", "taf", "fm"),
    ),
    _row(
        "BECMG_PRESENT",
        "info",
        "This {product} includes a BECMG (becoming) change group. Conversion can continue.",
        product="taf",
        tags=("change", "taf", "becmg"),
    ),
    _row(
        "PROB_PRESENT",
        "info",
        "This {product} includes a PROB30 or PROB40 probability group. Conversion can continue.",
        product="taf",
        tags=("change", "taf", "prob"),
    ),
    _row(
        "TL_PRESENT",
        "info",
        "This {product} includes a TL (until) time qualifier. Conversion can continue.",
        product="taf",
        tags=("change", "taf", "tl"),
    ),
    _row(
        "AT_PRESENT",
        "info",
        "This {product} includes an AT time qualifier. Conversion can continue.",
        product="taf",
        tags=("change", "taf", "at"),
    ),
    # Catalog stubs + TAF emitter codes (lint uses MISSING_CHANGE_PERIOD / EMPTY_CHANGE_GROUP).
    _row(
        "CHANGE_GROUP_MISSING_PERIOD",
        "error",
        "This {product} change indicator ({token}) is missing its time period. Add ddhh/ddhh after TEMPO or BECMG, or FMddhhmm after FM.",
        tags=("change", "taf", "tempo", "becmg", "fm", "cmo-testlog"),
    ),
    _row(
        "CHANGE_GROUP_EMPTY",
        "warning",
        "This {product} change group ({token}) has no forecast elements after the time period. Add at least one changed condition, or remove the empty group.",
        tags=("change", "taf", "tempo", "becmg", "cmo-testlog"),
    ),
    _row(
        "MISSING_CHANGE_PERIOD",
        "error",
        "This {product} change indicator is missing the time period (ddhh/ddhh). Add the period after TEMPO, BECMG, or INTER.",
        product="taf",
        tags=("change", "taf", "period"),
    ),
    _row(
        "EMPTY_CHANGE_GROUP",
        "error",
        "This {product} change group (TEMPO, BECMG, FM, or INTER) states no forecast conditions. Add wind, visibility, weather, and/or cloud after the period.",
        product="taf",
        tags=("change", "taf", "conditions"),
    ),
    _row(
        "TS_WITHOUT_CB",
        "warning",
        "This {product} reports thunderstorm (TS) without a CB cloud group in the same forecast or observation segment. Add CB (or VVhhh / AUTO ///) when thunderstorm is coded.",
        tags=("weather", "cloud", "taf", "metar", "speci", "wmo782", "cmo-testlog"),
    ),
    _row(
        "VCSH_PRESENT",
        "info",
        "This {product} includes VCSH (showers in the vicinity). VCSH is a valid Code table 4678 weather group. Conversion can continue.",
        tags=("weather", "metar", "speci", "cmo-testlog", "vcsh"),
    ),
)
