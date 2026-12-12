"""user timezone

Revision ID: 24d5ef2111aa
Revises: f6abd0063eb0
Create Date: 2026-12-13 00:44:47.106451

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "24d5ef2111aa"
down_revision: str | Sequence[str] | None = "f6abd0063eb0"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    # Existing users keep null: the website fills it from the browser on the next visit.
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.add_column(sa.Column("timezone", sa.String(length=64), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.drop_column("timezone")
