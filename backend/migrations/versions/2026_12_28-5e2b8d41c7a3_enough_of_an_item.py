"""enough of an item, and its photo

As much of an item as the household wants to have; the minimums that are set already stay.
The random name of the photo of an item.

Revision ID: 5e2b8d41c7a3
Revises: c41f7e90b5d2
Create Date: 2026-12-28 01:30:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "5e2b8d41c7a3"
down_revision: str | Sequence[str] | None = "c41f7e90b5d2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("stock_items") as batch_op:
        batch_op.add_column(sa.Column("enough", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("photo_token", sa.String(length=64), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("stock_items") as batch_op:
        batch_op.drop_column("photo_token")
        batch_op.drop_column("enough")
