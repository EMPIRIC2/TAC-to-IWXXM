"""Dissemination preparation and WIS2 setup storage (FR-096, FR-097).

Revision ID: 20261218_0042
Revises: 20261218_0041
Create Date: 2026-12-18

Per-operator rows for bulletin station defaults, the address book, saved
bulletin drafts and the WIS2 setup (centre details, what to publish,
catalogue description). No transport: nothing here sends a bulletin, and no
WIS2 credential column exists until a transport does.
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20261218_0042"
down_revision: str | None = "20261218_0041"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _stamp(name: str) -> sa.Column[object]:
    """Return a NOT NULL timestamptz column defaulting to now().

    Parameters
    ----------
    name :
        Column name.

    Returns
    -------
    sa.Column
        Column definition.
    """
    return sa.Column(name, sa.TIMESTAMP(timezone=True), nullable=False, server_default=sa.text("now()"))


def upgrade() -> None:
    """Create the dissemination and WIS2 setup tables."""
    op.create_table(
        "dissemination_station_defaults",
        sa.Column("user_id", sa.Text(), primary_key=True),
        sa.Column("icao", sa.String(4), primary_key=True),
        sa.Column("metar_ttaaii", sa.String(6), nullable=True),
        sa.Column("taf_ttaaii", sa.String(6), nullable=True),
        sa.Column("cccc", sa.String(4), nullable=True),
        _stamp("updated_at"),
    )
    op.create_table(
        "dissemination_contacts",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("channel", sa.String(8), nullable=False),
        sa.Column("address", sa.String(320), nullable=False),
        sa.Column("products", sa.JSON(), nullable=False),
        sa.Column("last_sent_at", sa.TIMESTAMP(timezone=True), nullable=True),
        _stamp("created_at"),
        _stamp("updated_at"),
        sa.CheckConstraint(
            "channel IN ('edis', 'wis2', 'email', 'amhs')",
            name="ck_dissemination_contacts_channel",
        ),
    )
    op.create_index("ix_dissemination_contacts_user", "dissemination_contacts", ["user_id"])
    op.create_table(
        "dissemination_drafts",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column("user_id", sa.Text(), nullable=False),
        sa.Column("title", sa.String(120), nullable=False, server_default=""),
        sa.Column("payload", sa.JSON(), nullable=False),
        _stamp("created_at"),
        _stamp("updated_at"),
    )
    op.create_index("ix_dissemination_drafts_user", "dissemination_drafts", ["user_id"])
    op.create_table(
        "wis2_setups",
        sa.Column("user_id", sa.Text(), primary_key=True),
        sa.Column("centre_name", sa.String(120), nullable=False, server_default=""),
        sa.Column("country", sa.String(80), nullable=False, server_default=""),
        sa.Column("centre_id", sa.String(64), nullable=False, server_default=""),
        sa.Column("contact_email", sa.String(320), nullable=False, server_default=""),
        sa.Column("publish", sa.JSON(), nullable=False),
        sa.Column("catalogue", sa.JSON(), nullable=False),
        _stamp("updated_at"),
    )


def downgrade() -> None:
    """Drop the dissemination and WIS2 setup tables."""
    op.drop_table("wis2_setups")
    op.drop_index("ix_dissemination_drafts_user", table_name="dissemination_drafts")
    op.drop_table("dissemination_drafts")
    op.drop_index("ix_dissemination_contacts_user", table_name="dissemination_contacts")
    op.drop_table("dissemination_contacts")
    op.drop_table("dissemination_station_defaults")
