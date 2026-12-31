"""Regular expressions and tables that several modules use."""

from __future__ import annotations

import re

AHL_LINE = re.compile(
    r"^(?P<tt>[A-Z]{2})(?P<aa>[A-Z]{2})(?P<ii>\d{2})\s+"
    r"(?P<cccc>[A-Z]{4})\s+(?P<yygggg>\d{6})"
    r"(?:\s+(?P<bbb>[A-Z]{1,3}))?\s*$"
)


__all__ = ["AHL_LINE"]
