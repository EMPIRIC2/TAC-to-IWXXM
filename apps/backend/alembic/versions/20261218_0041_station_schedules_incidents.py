"""Station report schedules and incidents (FR-094, FR-095).

Revision ID: 20261218_0041
Revises: 20261218_0040
Create Date: 2026-12-18

``station_report_schedules`` holds the expected METAR and TAF schedule per
station, written by signed-in operators; Availability is measured only
where a schedule exists. ``station_incidents`` is the incident log for
below-target metrics.
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20261218_0041"
down_revision: str | None = "20261218_0040"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Create station_report_schedules and station_incidents."""
    op.create_table(
        "station_report_schedules",
        sa.Column("icao", sa.String(4), primary_key=True),
        sa.Column("metar_interval_minutes", sa.SmallInteger(), nullable=False),
        sa.Column("operating", sa.String(1), nullable=False),
        sa.Column("operating_hours_utc", sa.JSON(), nullable=True),
        sa.Column("taf_type_hours", sa.SmallInteger(), nullable=True),
        sa.Column("updated_by", sa.Text(), nullable=False),
        sa.Column(
            "created_at",
            sa.TIMESTAMP(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.TIMESTAMP(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint(
            "metar_interval_minutes IN (30, 60)",
            name="ck_station_report_schedules_interval",
        ),
        sa.CheckConstraint("operating IN ('F', 'P')", name="ck_station_report_schedules_operating"),
        sa.CheckConstraint(
            "taf_type_hours IS NULL OR taf_type_hours IN (9, 24, 30)",
            name="ck_station_report_schedules_taf",
        ),
    )
    op.create_table(
        "station_incidents",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column("icao", sa.String(4), nullable=False),
        sa.Column("metric", sa.String(40), nullable=False),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("detail", sa.Text(), nullable=False, server_default=""),
        sa.Column("corrective_action", sa.Text(), nullable=False, server_default=""),
        sa.Column("status", sa.String(8), nullable=False, server_default="open"),
        sa.Column("opened_by", sa.Text(), nullable=False),
        sa.Column(
            "opened_at",
            sa.TIMESTAMP(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column("closed_by", sa.Text(), nullable=True),
        sa.Column("closed_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column(
            "updated_at",
            sa.TIMESTAMP(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint("status IN ('open', 'closed')", name="ck_station_incidents_status"),
    )
    op.create_index("ix_station_incidents_status_opened", "station_incidents", ["status", "opened_at"])
    op.create_index("ix_station_incidents_icao", "station_incidents", ["icao"])


def downgrade() -> None:
    """Drop station_incidents and station_report_schedules."""
    op.drop_index("ix_station_incidents_icao", table_name="station_incidents")
    op.drop_index("ix_station_incidents_status_opened", table_name="station_incidents")
    op.drop_table("station_incidents")
    op.drop_table("station_report_schedules")
