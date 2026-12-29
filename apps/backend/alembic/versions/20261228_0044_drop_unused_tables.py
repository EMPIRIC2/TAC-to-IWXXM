"""Drop the ten tables behind the removed API routes (FR-102 / D-037).

Revision ID: 20261228_0044
Revises: 20261220_0043
Create Date: 2026-12-28

The routes that wrote these tables are gone: profile presets, overlays, rule
packs and templates, evaluation jobs, and usage analytics. The rows are
deleted for good. ``downgrade`` creates the tables again, but empty.

``tac_library_assets`` stays: convert still reads it for custom library ids.
[Corpus: fr FR-102] [Corpus: raid D-037]
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20261228_0044"
down_revision: str | None = "20261220_0043"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Tables with a foreign key come before the table they point to.
DROPPED_TABLES = (
    "tac_profile_presets",
    "tac_profile_overlays",
    "tac_profile_rule_packs",
    "tac_dissemination_templates",
    "tac_conversion_templates",
    "evaluation_results",
    "evaluation_jobs",
    "privacy_consent_records",
    "usage_events",
    "error_reports",
)


def _id() -> sa.Column[object]:
    """
    UUID primary key with a server default.

    Returns
    -------
    sa.Column
        ``id`` column.
    """
    return sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()"))


def _uuid(name: str, *, nullable: bool = False) -> sa.Column[object]:
    """
    UUID column.

    Parameters
    ----------
    name : str
        Column name.
    nullable : bool
        Whether NULL is allowed.

    Returns
    -------
    sa.Column
        UUID column.
    """
    return sa.Column(name, postgresql.UUID(as_uuid=True), nullable=nullable)


def _text(name: str, *, nullable: bool = False, default: str | None = None) -> sa.Column[object]:
    """
    Text column.

    Parameters
    ----------
    name : str
        Column name.
    nullable : bool
        Whether NULL is allowed.
    default : str | None
        Server default text.

    Returns
    -------
    sa.Column
        Text column.
    """
    return sa.Column(name, sa.Text(), nullable=nullable, server_default=default)


def _json(name: str, default: str) -> sa.Column[object]:
    """
    JSONB column with a literal default.

    Parameters
    ----------
    name : str
        Column name.
    default : str
        JSON literal.

    Returns
    -------
    sa.Column
        JSONB column.
    """
    return sa.Column(name, postgresql.JSONB(), nullable=False, server_default=sa.text(f"'{default}'::jsonb"))


def _flag(name: str) -> sa.Column[object]:
    """
    Boolean column that defaults to false.

    Parameters
    ----------
    name : str
        Column name.

    Returns
    -------
    sa.Column
        Boolean column.
    """
    return sa.Column(name, sa.Boolean(), nullable=False, server_default=sa.false())


def _now(name: str) -> sa.Column[object]:
    """
    Timestamp column that defaults to the current time.

    Parameters
    ----------
    name : str
        Column name.

    Returns
    -------
    sa.Column
        Timestamp column.
    """
    return sa.Column(name, sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()"))


def _profile_table(name: str, *columns: sa.schema.SchemaItem) -> None:
    """
    Create one user-owned profile table with its slug rule and index.

    Parameters
    ----------
    name : str
        Table name.
    *columns : sa.schema.SchemaItem
        Columns and constraints between ``slug`` and the timestamps.
    """
    op.create_table(
        name,
        _id(),
        _uuid("user_id"),
        _text("slug"),
        *columns,
        _now("created_at"),
        _now("updated_at"),
        sa.UniqueConstraint("user_id", "slug", name=f"uq_{name}_user_slug"),
    )
    op.create_index(f"ix_{name}_user_id", name, ["user_id"])


def upgrade() -> None:
    """Drop the ten tables and their rows."""
    for table in DROPPED_TABLES:
        op.execute(f"DROP TABLE IF EXISTS {table}")


def _create_profile_tables() -> None:
    """Create the five profile tables, empty."""
    _profile_table(
        "tac_profile_rule_packs",
        _text("profile"),
        _text("product"),
        _text("stage"),
        _text("severity"),
        _text("when_expr", default=""),
        _text("message", default=""),
        _text("standard_reference", default=""),
    )
    _profile_table(
        "tac_profile_overlays",
        _text("base_profile_id"),
        _json("body", "{}"),
        _text("signature"),
        _flag("shared"),
    )
    _profile_table(
        "tac_profile_presets",
        _text("name"),
        _text("semantic_profile"),
        _text("iwxxm_version"),
        _json("extensions", "[]"),
        _text("report_variant", nullable=True),
        _uuid("overlay_id", nullable=True),
        _flag("shared"),
        sa.ForeignKeyConstraint(
            ["overlay_id"],
            ["tac_profile_overlays.id"],
            name="fk_tac_profile_presets_overlay_id",
            ondelete="SET NULL",
        ),
    )
    _profile_table(
        "tac_dissemination_templates",
        _text("name"),
        _text("sink_type"),
        _text("product", nullable=True),
        _flag("ddl"),
        _json("params", "{}"),
        _flag("shared"),
    )
    _profile_table(
        "tac_conversion_templates",
        _text("name"),
        _text("iwxxm_block"),
        _json("slots", "[]"),
        _text("sample", default=""),
        _text("comments", nullable=True),
        _text("fork_of", nullable=True),
        _flag("shared"),
    )


def _create_evaluation_tables() -> None:
    """Create the evaluation tables, empty."""
    op.create_table(
        "evaluation_jobs",
        _id(),
        _uuid("user_id"),
        _text("status"),
        _text("mode"),
        sa.Column("station_count", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("progress", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("total_stations", sa.Integer(), nullable=False),
        sa.Column("summary_stats", postgresql.JSONB(), nullable=True),
        _text("error_message", nullable=True),
        _now("created_at"),
        _now("updated_at"),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "status IN ('pending', 'running', 'completed', 'failed')", name="evaluation_jobs_status_check"
        ),
        sa.CheckConstraint("mode IN ('single', 'random', 'all')", name="evaluation_jobs_mode_check"),
    )
    op.create_index("idx_evaluation_jobs_user_id", "evaluation_jobs", ["user_id"])
    op.create_index("idx_evaluation_jobs_created_at", "evaluation_jobs", [sa.text("created_at DESC")])
    op.create_table(
        "evaluation_results",
        _id(),
        _uuid("job_id"),
        _text("station_id"),
        _text("tac_input", nullable=True),
        _text("our_iwxxm", nullable=True),
        _text("their_iwxxm", nullable=True),
        _text("comparison_status"),
        sa.Column("comparison_detail", postgresql.JSONB(), nullable=True),
        sa.Column("errors", postgresql.JSONB(), nullable=True),
        _now("created_at"),
        sa.ForeignKeyConstraint(
            ["job_id"], ["evaluation_jobs.id"], name="evaluation_results_job_id_fkey", ondelete="CASCADE"
        ),
        sa.CheckConstraint(
            "comparison_status IN ('pass', 'fail', 'error')", name="evaluation_results_comparison_status_check"
        ),
    )
    op.create_index("idx_evaluation_results_job_id", "evaluation_results", ["job_id"])


def _create_privacy_tables() -> None:
    """Create the usage analytics tables, empty."""
    op.create_table(
        "privacy_consent_records",
        _id(),
        _uuid("client_id"),
        sa.Column("analytics", sa.Boolean(), nullable=False),
        sa.Column("error_reports", sa.Boolean(), nullable=False),
        _text("source"),
        _flag("dnt"),
        _text("policy_version"),
        _now("recorded_at"),
        sa.Column("seq", sa.BigInteger(), sa.Identity(always=True), nullable=False),
    )
    op.create_index(
        "ix_privacy_consent_records_client_recorded",
        "privacy_consent_records",
        ["client_id", "recorded_at", "seq"],
    )
    op.create_table(
        "usage_events",
        _id(),
        _uuid("client_id"),
        _text("name"),
        _text("page"),
        _text("product", nullable=True),
        sa.Column("duration_ms", sa.Integer(), nullable=True),
        sa.Column("viewport_w", sa.Integer(), nullable=True),
        sa.Column("viewport_h", sa.Integer(), nullable=True),
        _text("browser", nullable=True),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        _now("received_at"),
    )
    op.create_table(
        "error_reports",
        _id(),
        _uuid("client_id"),
        _text("kind"),
        _text("message"),
        _text("page"),
        _text("browser", nullable=True),
        _text("stack", nullable=True),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        _now("received_at"),
    )
    for table in ("usage_events", "error_reports"):
        op.create_index(f"ix_{table}_client_id", table, ["client_id"])
        op.create_index(f"ix_{table}_occurred_at", table, ["occurred_at"])


def downgrade() -> None:
    """Create the ten tables again, empty."""
    _create_profile_tables()
    _create_evaluation_tables()
    _create_privacy_tables()
