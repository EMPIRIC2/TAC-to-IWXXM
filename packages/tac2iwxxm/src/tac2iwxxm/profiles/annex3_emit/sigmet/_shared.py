"""Annex-3 profile XML writers - sigmet."""

from __future__ import annotations

# Imports/constants consumed by exec'd part bodies.
import re
from datetime import datetime, timedelta
from typing import Any, cast
from xml.sax.saxutils import escape

from tac2iwxxm.profiles.annex3_emit._common import *
