"""Drop the dissemination and WIS2 setup tables (FR-102 / D-037).

Revision ID: 20261228_0045
Revises: 20261228_0044
Create Date: 2026-12-28

The routes that wrote these tables are gone. The rows (station defaults,
address book, drafts and WIS2 setup) are deleted for good. ``downgrade``
creates the tables again, but empty. [Corpus: fr FR-102] [Corpus: raid D-037]
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20261228_0045"
down_revision: str | None = "20261228_0044"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

DROPPED_TABLES = (
    "dissemination_station_defaults",
    "dissemination_contacts",
    "dissemination_drafts",
    "wis2_setups",
)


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


def upgrade() -> None:
    """Drop the four tables and their rows."""
    for table in DROPPED_TABLES:
        op.drop_table(table, if_exists=True)


def downgrade() -> None:
    """Create the four tables again, empty."""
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
