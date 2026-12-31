"""Patterns of the groups that both the report and its trends hold."""

from __future__ import annotations

import re

# In every group below, a solidus means that the value was not observed.
WIND = re.compile(
    r"(?<![\w/])(?P<dir>\d{3}|VRB|///)(?P<above>P)?(?P<spd>\d{2,3}|//)"
    r"(?:G(?P<gust_above>P)?(?P<gust>\d{2,3}))?(?P<uom>KT|MPS)\b"
)


CAVOK = re.compile(r"\bCAVOK\b")


# ``INTER`` and ``PROB`` groups have no place in a METAR trend, but they do end the observation.
_TREND_KIND = r"\b(?:BECMG|TEMPO|NOSIG|NOISG|INTER|PROB\d{2})\b"


TREND_GROUP = re.compile(rf"(?P<kind>{_TREND_KIND})(?P<body>.*?)(?={_TREND_KIND}|$)", re.DOTALL)


__all__ = ["CAVOK", "TREND_GROUP", "WIND"]
