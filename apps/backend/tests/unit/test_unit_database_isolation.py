"""Unit tests must not inherit a real database from the environment.

CI exports ``DATABASE_URL`` for every job. Without the reset in
``tests/unit/conftest.py`` convert and Station health tests connect to it.

[Corpus: tests]
"""

from __future__ import annotations

import os

import pytest


@pytest.mark.unit
@pytest.mark.parametrize("name", ["DATABASE_URL", "SUPABASE_DB_URL", "LIVE_MAP_CACHE_URL"])
def test_database_urls_are_dropped_for_unit_tests(name: str) -> None:
    assert name not in os.environ
