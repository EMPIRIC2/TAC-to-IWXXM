"""TC-CI-DB-001: no workflow hands the hosted product database to a job.

``ci-cd.yml`` set ``DATABASE_URL`` from the repository secret for every job, so
the API that the browser jobs start wrote test rows to a hosted database.

[Corpus: tests] [Corpus: ops] [Corpus: env]
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest

WORKFLOWS = sorted(
    (Path(__file__).resolve().parents[2] / ".github" / "workflows").glob("*.yml")
)
PRODUCT_DATABASE_SECRET = re.compile(
    r"secrets\.(?:DATABASE_URL|SUPABASE_DB_URL|LIVE_MAP_CACHE_URL)\b"
)


def test_tc_ci_db_001_finds_the_workflows() -> None:
    assert any(path.name == "ci-cd.yml" for path in WORKFLOWS)


@pytest.mark.parametrize("path", WORKFLOWS, ids=lambda path: path.name)
def test_tc_ci_db_001_no_hosted_database_secret(path: Path) -> None:
    assert PRODUCT_DATABASE_SECRET.findall(path.read_text(encoding="utf-8")) == []
