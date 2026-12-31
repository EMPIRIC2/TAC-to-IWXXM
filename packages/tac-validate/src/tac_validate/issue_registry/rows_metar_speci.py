"""Issues of METAR and SPECI groups. Some, such as MISSING_CCCC, also serve other products."""

from __future__ import annotations

from tac_validate.issue_registry.spec import IssueSpec, row

METAR_SPECI_ISSUES: tuple[IssueSpec, ...] = (
    row(
        "MISSING_CCCC",
        "error",
        "This {product} is missing the ICAO station location (CCCC). Add the four-letter location.",
        tags=("station", "metar", "speci", "taf", "sigmet", "airmet"),
    ),
    row(
        "MISSING_OBS_TIME",
        "error",
        "This {product} is missing the observation time (ddhhmmZ). Add the time group.",
        tags=("time", "metar", "speci"),
    ),
    row(
        "MISSING_DECODE_MATCH",
        "error",
        "This {product} could not be decoded for theme checks. Fix the TAC so decode succeeds.",
        tags=("match", "metar"),
    ),
    row(
        "PARTIAL_DECODE",
        "warning",
        "Some TAC tokens were not decoded. Conversion can still continue; review residual groups.",
        tags=("decode", "residual"),
    ),
    row(
        "ODD_FIELD_ORDER",
        "error",
        "{product} groups out of A3-2 order (CCCC -> ddhhmmZ -> wind)",
        tags=("order", "station", "time", "metar", "speci"),
    ),
    row(
        "MISSING_WIND",
        "error",
        "This {product} is missing the surface wind group. Add the wind group.",
        tags=("wind", "metar", "speci"),
    ),
    row(
        "MISSING_VISIBILITY",
        "error",
        "This {product} is missing visibility or CAVOK. Add a visibility group or CAVOK.",
        tags=("visibility", "metar", "speci"),
    ),
    row(
        "INVALID_VISIBILITY",
        "error",
        "This {product} has an invalid visibility token. Use statute miles (SM), meters, kilometres (KM), or CAVOK.",
        tags=("visibility", "metar", "speci"),
    ),
    row(
        "INVALID_WEATHER",
        "error",
        "This {product} has an invalid present-weather token {token!r}. Correct the weather group.",
        tags=("weather", "metar", "speci"),
    ),
    row(
        "MISSING_TEMP_DEWPOINT",
        "error",
        "This {product} is missing temperature/dewpoint (tt/td). Add the temperature group.",
        tags=("temperature", "metar", "speci"),
    ),
    row(
        "DEWPOINT_NOT_OBSERVABLE",
        "info",
        "This {product} shows dewpoint as not observable (tt///). Temperature is present. Conversion can continue.",
        tags=("temperature", "metar", "speci", "auto"),
    ),
    row(
        "MISSING_QNH",
        "error",
        "This {product} is missing QNH or altimeter (Qnnnn or Annnn). Add the pressure group.",
        tags=("pressure", "metar", "speci"),
    ),
    row(
        "INVALID_CLOUD_TOKEN",
        "error",
        "This {product} has an invalid cloud or VV token {token!r}. Correct the cloud group.",
        tags=("cloud", "metar", "speci"),
    ),
    row(
        "CLOUD_CB_OR_TCU",
        "info",
        "This {product} cloud group includes convective type CB or TCU. Conversion can continue.",
        tags=("cloud", "metar", "speci", "cb", "tcu"),
    ),
    row(
        "CLOUD_TYPE_NOT_OBSERVABLE",
        "info",
        "This {product} cloud group uses /// because convective cloud type was not observed. Conversion can continue.",
        tags=("cloud", "metar", "speci", "auto"),
    ),
    row(
        "INVALID_REMARK",
        "error",
        "This {product} has a malformed remark group {token!r}. Correct the remark.",
        tags=("remark", "metar", "speci"),
    ),
    row(
        "MALFORMED_SOURCE_TOKEN",
        "warning",
        "This {product} has a token that looks garbled or mistyped: {token!r}. Review and correct it.",
        tags=("parse_gate", "metar", "speci", "taf", "sigmet"),
    ),
    row(
        "AUTO_PRESENT",
        "info",
        "This {product} was produced by an automatic station (AUTO). Conversion can continue.",
        tags=("modifier", "metar", "speci"),
    ),
    row(
        "COR_PRESENT",
        "info",
        "This {product} is a correction (COR). Conversion can continue.",
        tags=("modifier", "metar", "speci", "taf"),
    ),
    row(
        "AMD_PRESENT",
        "info",
        "This {product} is an amendment (AMD). Conversion can continue.",
        product="taf",
        tags=("modifier", "taf"),
    ),
    row(
        "NIL_REPORT",
        "info",
        "This {product} is a NIL report (no observation or forecast for the period). Conversion can continue.",
        tags=("nil", "metar", "speci", "taf"),
    ),
    row(
        "CNL_REPORT",
        "info",
        "This {product} is a cancel (CNL) that withdraws a prior forecast. Conversion can continue.",
        product="taf",
        tags=("cnl", "taf"),
    ),
    row(
        "INVALID_NIL",
        "error",
        "This {product} is marked NIL but still has body groups. NIL must stand alone. Remove the body content.",
        tags=("nil", "metar", "speci", "taf"),
    ),
    row(
        "MULTI_REPORT_BULLETIN",
        "info",
        "This {product} bulletin has more than one TAC report. Convert one report at a time.",
        tags=("bulletin", "metar", "speci", "taf", "sigmet", "airmet", "one_report"),
    ),
    row(
        "NOSIG_PRESENT",
        "info",
        "This {product} includes NOSIG (no significant change expected). Conversion can continue.",
        tags=("trend", "metar", "speci"),
    ),
    row(
        "TEMPO_PRESENT",
        "info",
        "This {product} includes TEMPO (temporary fluctuations). Conversion can continue.",
        tags=("trend", "change", "metar", "speci", "taf"),
    ),
    row(
        "RVR_PRESENT",
        "info",
        "This {product} includes runway visual range (RVR) groups. Conversion can continue.",
        tags=("rvr", "metar", "speci"),
    ),
    row(
        "INVALID_RVR",
        "error",
        "This {product} has an invalid RVR token {token!r}. Correct the RVR group.",
        tags=("rvr", "metar", "speci"),
    ),
    row(
        "WIND_VRB_OR_GUST",
        "info",
        "This {product} wind group uses variable direction (VRB) and/or a gust. Conversion can continue.",
        tags=("wind", "metar", "speci"),
    ),
    row(
        "INVALID_WIND",
        "error",
        "This {product} has an invalid wind token {token!r}. Correct the wind group.",
        tags=("wind", "metar", "speci"),
    ),
)
