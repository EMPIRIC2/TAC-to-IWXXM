"""Allow VONA in History (FR-061 / FR-088).

Revision ID: 20261231_0047
Revises: 20261228_0046
Create Date: 2026-12-31

The product check of ``tac_work_sessions`` did not list ``vona``, so History stored a
VONA as ``sigmet``. Rows that are there stay as they are. ``downgrade`` stores the VONA
rows as ``sigmet`` again. [Corpus: fr FR-061 FR-088]
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261231_0047"
down_revision: str | None = "20261228_0046"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLE = "tac_work_sessions"
CHECK = "tac_work_sessions_product_check"
PRODUCTS = ("airmet", "metar", "sigmet", "speci", "taf", "vaa", "tca", "swxa")


def _set_products(products: tuple[str, ...]) -> None:
    """Replace the product check.

    Parameters
    ----------
    products : tuple of str
        Products the table accepts.
    """
    op.drop_constraint(CHECK, TABLE, type_="check")
    op.create_check_constraint(CHECK, TABLE, sa.column("product").in_(products))


def upgrade() -> None:
    """Accept ``vona``."""
    _set_products((*PRODUCTS, "vona"))


def downgrade() -> None:
    """Refuse ``vona`` again; its rows become ``sigmet``."""
    sessions = sa.table(TABLE, sa.column("product"))
    op.execute(sa.update(sessions).where(sessions.c.product == "vona").values(product="sigmet"))
    _set_products(PRODUCTS)
