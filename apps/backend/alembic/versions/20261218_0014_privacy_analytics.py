"""Privacy consent, usage events, and error reports (TR-17 / FR-100).

Revision ID: 20261218_0014
Revises: 20261127_0013
Create Date: 2026-12-18

Consent records are append-only: the newest row per ``client_id`` is the
current choice, ordered by ``recorded_at`` then the identity column ``seq``
(two rows in the same transaction share ``NOW()``). Usage events and error reports hold no free report text.
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20261218_0014"
down_revision: str | None = "20261127_0013"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _id_column() -> sa.Column[object]:
    """
    UUID primary key with a server default.

    Returns
    -------
    sa.Column
        ``id`` column.
    """
    return sa.Column(
        "id",
        postgresql.UUID(as_uuid=True),
        primary_key=True,
        server_default=sa.text("gen_random_uuid()"),
    )


def _client_column() -> sa.Column[object]:
    """
    Anonymous browser client id.

    Returns
    -------
    sa.Column
        ``client_id`` column.
    """
    return sa.Column("client_id", postgresql.UUID(as_uuid=True), nullable=False)


def _received_column(name: str) -> sa.Column[object]:
    """
    Server timestamp column with ``NOW()`` default.

    Parameters
    ----------
    name : str
        Column name.

    Returns
    -------
    sa.Column
        Timestamp column.
    """
    return sa.Column(
        name,
        sa.TIMESTAMP(timezone=True),
        nullable=False,
        server_default=sa.text("NOW()"),
    )


def upgrade() -> None:
    """Create privacy_consent_records, usage_events, error_reports."""
    op.create_table(
        "privacy_consent_records",
        _id_column(),
        _client_column(),
        sa.Column("analytics", sa.Boolean(), nullable=False),
        sa.Column("error_reports", sa.Boolean(), nullable=False),
        sa.Column("source", sa.Text(), nullable=False),
        sa.Column("dnt", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("policy_version", sa.Text(), nullable=False),
        _received_column("recorded_at"),
        sa.Column("seq", sa.BigInteger(), sa.Identity(always=True), nullable=False),
    )
    op.create_index(
        "ix_privacy_consent_records_client_recorded",
        "privacy_consent_records",
        ["client_id", "recorded_at", "seq"],
    )
    op.create_table(
        "usage_events",
        _id_column(),
        _client_column(),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("page", sa.Text(), nullable=False),
        sa.Column("product", sa.Text(), nullable=True),
        sa.Column("duration_ms", sa.Integer(), nullable=True),
        sa.Column("viewport_w", sa.Integer(), nullable=True),
        sa.Column("viewport_h", sa.Integer(), nullable=True),
        sa.Column("browser", sa.Text(), nullable=True),
        sa.Column("occurred_at", sa.TIMESTAMP(timezone=True), nullable=False),
        _received_column("received_at"),
    )
    op.create_index("ix_usage_events_client_id", "usage_events", ["client_id"])
    op.create_index("ix_usage_events_occurred_at", "usage_events", ["occurred_at"])
    op.create_table(
        "error_reports",
        _id_column(),
        _client_column(),
        sa.Column("kind", sa.Text(), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("page", sa.Text(), nullable=False),
        sa.Column("browser", sa.Text(), nullable=True),
        sa.Column("stack", sa.Text(), nullable=True),
        sa.Column("occurred_at", sa.TIMESTAMP(timezone=True), nullable=False),
        _received_column("received_at"),
    )
    op.create_index("ix_error_reports_client_id", "error_reports", ["client_id"])
    op.create_index("ix_error_reports_occurred_at", "error_reports", ["occurred_at"])


def downgrade() -> None:
    """Drop the privacy tables."""
    op.drop_index("ix_error_reports_occurred_at", table_name="error_reports")
    op.drop_index("ix_error_reports_client_id", table_name="error_reports")
    op.drop_table("error_reports")
    op.drop_index("ix_usage_events_occurred_at", table_name="usage_events")
    op.drop_index("ix_usage_events_client_id", table_name="usage_events")
    op.drop_table("usage_events")
    op.drop_index(
        "ix_privacy_consent_records_client_recorded",
        table_name="privacy_consent_records",
    )
    op.drop_table("privacy_consent_records")
