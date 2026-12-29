"""Unit-test environment guard."""

from __future__ import annotations

import os

# CI sets these for deploy jobs. Unit tests must never open or write to that
# database, so drop them before any test module or app start-up reads them.
for _name in ("DATABASE_URL", "SUPABASE_DB_URL", "LIVE_MAP_CACHE_URL"):
    os.environ.pop(_name, None)
