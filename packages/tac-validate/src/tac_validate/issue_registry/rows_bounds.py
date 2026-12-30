"""Issue registry rows for impossible and unusual values."""

from __future__ import annotations

from tac_validate.issue_registry.spec import IssueSpec, _row

_AERODROME = ("metar", "speci", "taf")
_AREA = ("sigmet", "airmet", "vaa", "tca")
_ADVISORY = ("vaa", "tca", "swxa", "vona")
_ALL = (*_AERODROME, "sigmet", "airmet", *_ADVISORY)

ISSUES_BOUNDS: tuple[IssueSpec, ...] = (
    _row("TIME_IMPOSSIBLE", "error", "{token} is not a real date or time.", tags=("time", *_ALL)),
    _row(
        "PERIOD_END_BEFORE_START",
        "error",
        "{token} ends before it starts.",
        tags=("time", "taf", "sigmet", "airmet"),
    ),
    _row(
        "CHANGE_OUTSIDE_PERIOD",
        "error",
        "{token} is outside the period of the TAF.",
        product="taf",
        tags=("time", "taf", "change"),
    ),
    _row(
        "NEXT_ISSUE_BEFORE_THIS",
        "error",
        "The next issue time {token} is before the time of this report.",
        tags=("time", *_ADVISORY),
    ),
    _row(
        "WIND_DIRECTION_IMPOSSIBLE",
        "error",
        "The wind direction in {token} is over 360 degrees.",
        tags=("wind", *_AERODROME),
    ),
    _row(
        "WIND_GUST_NOT_ABOVE_MEAN",
        "error",
        "The gust in {token} is not above the mean wind speed.",
        tags=("wind", *_AERODROME),
    ),
    _row(
        "WIND_SPEED_IMPOSSIBLE",
        "error",
        "The wind speed {token} is higher than any wind on record.",
        tags=("wind", "tca", *_AERODROME),
    ),
    _row(
        "TEMPERATURE_IMPOSSIBLE",
        "error",
        "The temperature in {token} is outside -90 to 60 °C.",
        tags=("temperature", *_AERODROME),
    ),
    _row(
        "PRESSURE_IMPOSSIBLE",
        "error",
        "The pressure {token} is outside the range that can occur.",
        tags=("pressure", "metar", "speci", "tca"),
    ),
    _row(
        "RUNWAY_IMPOSSIBLE",
        "error",
        "The runway in {token} does not exist. Runways are 01 to 36.",
        tags=("runway", "metar", "speci"),
    ),
    _row(
        "POSITION_IMPOSSIBLE",
        "error",
        "{token} is not on the globe. Latitude is up to 90 degrees and longitude up to 180.",
        tags=("position", "vona", "swxa", *_AREA),
    ),
    _row(
        "LEVELS_REVERSED",
        "error",
        "The lower level in {token} is above the upper level.",
        tags=("level", *_AREA),
    ),
    _row(
        "ELEVATION_IMPOSSIBLE",
        "error",
        "The volcano height {token} is over 8100 m (27000 ft).",
        tags=("level", "vaa", "vona"),
    ),
    _row(
        "ADVISORY_NUMBER_FORMAT",
        "error",
        "The number {token} needs the year, a solidus and the number, like 2024/4.",
        tags=("number", *_ADVISORY),
    ),
    _row(
        "SEQUENCE_NUMBER_FORMAT",
        "error",
        "The sequence number {token} is not like 2 or T01.",
        tags=("number", "sigmet", "airmet"),
    ),
    _row(
        "TAF_PERIOD_UNUSUAL",
        "warning",
        "The period {token} is longer than 30 hours.",
        product="taf",
        tags=("time", "taf"),
    ),
    _row(
        "WIND_SPEED_UNUSUAL",
        "warning",
        "The wind speed in {token} is 100 kt or more. Check it.",
        tags=("wind", *_AERODROME),
    ),
    _row(
        "CLOUD_BASE_UNUSUAL",
        "warning",
        "The cloud base in {token} is above 60000 ft. Check it.",
        tags=("cloud", *_AERODROME),
    ),
    _row(
        "POSITION_MINUTES_UNUSUAL",
        "warning",
        "The minutes in {token} are 60 or more. Check them.",
        tags=("position", "vona", "swxa", *_AREA),
    ),
    _row(
        "LEVEL_UNUSUAL",
        "warning",
        "{token} is above FL650. Check it.",
        tags=("level", *_AREA),
    ),
    _row(
        "MOVEMENT_SPEED_UNUSUAL",
        "warning",
        "The movement speed {token} is over 150 kt (300 km/h). Check it.",
        tags=("movement", *_AREA),
    ),
    _row(
        "MOVEMENT_WITHOUT_SPEED",
        "warning",
        "{token} has no speed.",
        tags=("movement", *_AREA),
    ),
    _row(
        "CB_RADIUS_UNUSUAL",
        "warning",
        "The distance {token} is over 1000 NM. Check it.",
        product="tca",
        tags=("cloud", "tca"),
    ),
    _row(
        "VALUE_NOT_LISTED",
        "warning",
        "{token} is not in the WMO list for this group. It stays as typed, and it can be left out of the IWXXM.",
        tags=("membership", "wmo", "phenomenon", "sigmet", "airmet", "swxa", "tca"),
    ),
)

__all__ = ["ISSUES_BOUNDS"]
