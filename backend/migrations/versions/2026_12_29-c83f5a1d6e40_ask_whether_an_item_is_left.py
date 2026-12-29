"""ask whether an item is left

Whether the members are asked about an item that was not bought for longer than usual, and
the day somebody answered that there is still some.

Revision ID: c83f5a1d6e40
Revises: a4d70c19be52
Create Date: 2026-12-29 12:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "c83f5a1d6e40"
down_revision: str | Sequence[str] | None = "a4d70c19be52"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("stock_items") as batch_op:
        batch_op.add_column(
            sa.Column("ask", sa.Boolean(), server_default=sa.true(), nullable=False)
        )
        batch_op.add_column(sa.Column("seen_on", sa.Date(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("stock_items") as batch_op:
        batch_op.drop_column("seen_on")
        batch_op.drop_column("ask")
