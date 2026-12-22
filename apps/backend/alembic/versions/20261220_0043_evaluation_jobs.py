"""Evaluation job tables for ``/api/v1/eval/*``.

Revision ID: 20261220_0043
Revises: 20261218_0042
Create Date: 2026-12-20

The tables were only in ``scripts/db-setup/create_evaluation_tables.sql``
(Supabase-only: ``auth.users`` foreign key and RLS). A database built from
these migrations had no ``evaluation_jobs`` table, so every evaluation route
answered 503 (found by Schemathesis against Postgres). Columns match that
script; access is limited by ``user_id`` in ``evaluation_store``.
[Corpus: api] [Corpus: product §F30]
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op

revision: str = "20261220_0043"
down_revision: str | None = "20261218_0042"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Create evaluation_jobs and evaluation_results when missing."""
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS evaluation_jobs (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id UUID NOT NULL,
            status TEXT NOT NULL CHECK (status IN ('pending', 'running', 'completed', 'failed')),
            mode TEXT NOT NULL CHECK (mode IN ('single', 'random', 'all')),
            station_count INTEGER NOT NULL DEFAULT 0,
            progress INTEGER NOT NULL DEFAULT 0,
            total_stations INTEGER NOT NULL,
            summary_stats JSONB,
            error_message TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            completed_at TIMESTAMPTZ
        )
        """
    )
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS evaluation_results (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            job_id UUID NOT NULL REFERENCES evaluation_jobs(id) ON DELETE CASCADE,
            station_id TEXT NOT NULL,
            tac_input TEXT,
            our_iwxxm TEXT,
            their_iwxxm TEXT,
            comparison_status TEXT NOT NULL CHECK (comparison_status IN ('pass', 'fail', 'error')),
            comparison_detail JSONB,
            errors JSONB,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
        """
    )
    for statement in (
        "CREATE INDEX IF NOT EXISTS idx_evaluation_jobs_user_id ON evaluation_jobs(user_id)",
        "CREATE INDEX IF NOT EXISTS idx_evaluation_jobs_created_at ON evaluation_jobs(created_at DESC)",
        "CREATE INDEX IF NOT EXISTS idx_evaluation_results_job_id ON evaluation_results(job_id)",
    ):
        op.execute(statement)


def downgrade() -> None:
    """Drop the evaluation tables."""
    op.execute("DROP TABLE IF EXISTS evaluation_results")
    op.execute("DROP TABLE IF EXISTS evaluation_jobs")
