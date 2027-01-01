"""T5.1 / T5.2 - Snapshot checks for expand-cutover migration to tac_work_sessions."""

import re
from importlib.util import module_from_spec, spec_from_file_location
from io import StringIO
from pathlib import Path

from alembic.migration import MigrationContext
from alembic.operations import Operations
from src.models.work_session import WorkSessionProduct

# apps/backend/tests/unit → repo root (CI runs pytest with cwd=apps/backend)
_REPO_ROOT = Path(__file__).resolve().parents[4]
MIGRATION = _REPO_ROOT / "supabase/migrations/20260714000010_tac_work_sessions.sql"


def test_tac_work_sessions_migration_exists() -> None:
    assert MIGRATION.is_file(), f"missing expand-cutover migration at {MIGRATION}"


def test_tac_work_sessions_migration_expand_cutover() -> None:
    sql = MIGRATION.read_text(encoding="utf-8")
    assert "CREATE TABLE IF NOT EXISTS public.tac_work_sessions" in sql
    assert "product TEXT NOT NULL" in sql
    assert "tac_work_sessions_one_wip_per_user" in sql
    assert "INSERT INTO public.tac_work_sessions" in sql
    assert "FROM public.metar_work_sessions" in sql
    assert "DROP TABLE IF EXISTS public.metar_work_sessions" in sql
    assert "ENABLE ROW LEVEL SECURITY" in sql
    # : owner-only RLS (no admin browse USING clause)
    assert "public.is_admin()" not in sql
    assert "purge_stale_tac_work_sessions" in sql
    for product in ("metar", "speci", "taf", "sigmet", "airmet", "vaa", "tca"):
        assert product in sql


def test_tac_work_sessions_swxa_product_migration() -> None:
    """F28 / T11.5 - CHECK constraint expanded for product=swxa."""
    migration = _REPO_ROOT / "supabase/migrations/20260802000011_tac_work_sessions_swxa.sql"
    assert migration.is_file(), f"missing SWXA product migration at {migration}"
    sql = migration.read_text(encoding="utf-8")
    assert "swxa" in sql
    assert "tac_work_sessions_product_check" in sql


def test_tac_work_sessions_vona_product_migration() -> None:
    """F32 / T2.7 - CHECK constraint expanded for product=vona."""
    migration = _REPO_ROOT / "supabase/migrations/20260804000012_tac_work_sessions_vona.sql"
    assert migration.is_file(), f"missing VONA product migration at {migration}"
    sql = migration.read_text(encoding="utf-8")
    assert "vona" in sql
    assert "swxa" in sql
    assert "tac_work_sessions_product_check" in sql


def test_database_accepts_every_work_session_product() -> None:
    """The product check of the backend database lists each product of the API (FR-061, FR-088)."""
    path = _REPO_ROOT / "apps/backend/alembic/versions/20261231_0047_work_sessions_vona.py"
    spec = spec_from_file_location("work_sessions_vona", path)
    assert spec is not None
    assert spec.loader is not None
    revision = module_from_spec(spec)
    spec.loader.exec_module(revision)
    sql = StringIO()
    context = MigrationContext.configure(dialect_name="postgresql", opts={"as_sql": True, "output_buffer": sql})
    with Operations.context(context):
        revision.upgrade()
    assert set(re.findall(r"'(\w+)'", sql.getvalue())) == set(WorkSessionProduct)
