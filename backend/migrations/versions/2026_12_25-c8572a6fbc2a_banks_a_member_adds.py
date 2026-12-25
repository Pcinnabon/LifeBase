"""banks a member adds

Revision ID: c8572a6fbc2a
Revises: 951d84a604ae
Create Date: 2026-12-25 10:49:19.808383

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "c8572a6fbc2a"
down_revision: str | Sequence[str] | None = "951d84a604ae"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""

    op.create_table(
        "expense_banks",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=60), nullable=False),
        sa.Column("template", sa.JSON(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_expense_banks_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_expense_banks")),
    )
    with op.batch_alter_table("expense_banks", schema=None) as batch_op:
        batch_op.create_index(batch_op.f("ix_expense_banks_user_id"), ["user_id"], unique=False)


def downgrade() -> None:
    """Downgrade schema."""

    with op.batch_alter_table("expense_banks", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_expense_banks_user_id"))

    op.drop_table("expense_banks")
