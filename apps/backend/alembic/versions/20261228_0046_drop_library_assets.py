"""Drop the custom library table (FR-105 / D-038).

Revision ID: 20261228_0046
Revises: 20261228_0045
Create Date: 2026-12-28

The convert, lint and validate routes no longer take library ids, so nothing reads
the table. The rows are deleted for good. ``downgrade`` creates the table again, but
empty. [Corpus: fr FR-105] [Corpus: raid D-038]
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20261228_0046"
down_revision: str | None = "20261228_0045"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLE = "tac_library_assets"


def upgrade() -> None:
    """Drop the table and its rows."""
    op.drop_table(TABLE, if_exists=True)


def _stamp(name: str) -> sa.Column[object]:
    """Return a NOT NULL timestamptz column defaulting to now().

    Parameters
    ----------
    name : str
        Column name.

    Returns
    -------
    sa.Column
        Column definition.
    """
    return sa.Column(name, sa.TIMESTAMP(timezone=True), nullable=False, server_default=sa.text("now()"))


def downgrade() -> None:
    """Create the table again, empty."""
    op.create_table(
        TABLE,
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("slug", sa.Text(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("kind", sa.Text(), nullable=False),
        sa.Column("engine_profile_id", sa.Text(), nullable=False),
        sa.Column("attached_national_line", sa.Text(), nullable=False),
        sa.Column("body", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("fork_of", sa.Text(), nullable=True),
        sa.Column("shared", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        _stamp("created_at"),
        _stamp("updated_at"),
        sa.Column("yaml_body", sa.Text(), nullable=True),
        sa.Column("status", sa.Text(), nullable=False, server_default=sa.text("'draft'")),
        sa.Column("schema_version", sa.Integer(), nullable=False, server_default=sa.text("1")),
        sa.UniqueConstraint("user_id", "slug", name="uq_tac_library_assets_user_slug"),
        sa.CheckConstraint(
            "kind IN ('conversion','tac_validation','iwxxm_validation','dissemination','decoding')",
            name="ck_tac_library_assets_kind",
        ),
        sa.CheckConstraint("status IN ('draft','activated')", name="ck_tac_library_assets_status"),
    )
    op.create_index("ix_tac_library_assets_user_id", TABLE, ["user_id"])
    op.create_index("ix_tac_library_assets_kind", TABLE, ["kind"])
