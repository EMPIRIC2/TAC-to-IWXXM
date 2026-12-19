"""Live map report received time (FR-090, D-027).

Revision ID: 20261218_0040
Revises: 20261127_0013
Create Date: 2026-12-18

Adds ``received_at`` to ``live_map_reports`` so the Live feed can say when
this app received each report and whether it came in late. Rows stored
before this revision keep ``NULL`` (lateness unknown); new rows get the
insert time.
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261218_0040"
down_revision: str | None = "20261127_0013"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Add live_map_reports.received_at (no backfill), then default it to now()."""
    op.add_column(
        "live_map_reports",
        sa.Column("received_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.alter_column("live_map_reports", "received_at", server_default=sa.text("now()"))


def downgrade() -> None:
    """Drop live_map_reports.received_at."""
    op.drop_column("live_map_reports", "received_at")
