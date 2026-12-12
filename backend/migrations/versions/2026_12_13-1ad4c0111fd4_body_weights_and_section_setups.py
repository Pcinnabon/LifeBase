"""body weights and section setups

Revision ID: 1ad4c0111fd4
Revises: a7de65538351
Create Date: 2026-12-13 02:11:47.898967

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "1ad4c0111fd4"
down_revision: str | Sequence[str] | None = "a7de65538351"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "body_weights",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("date", sa.Date(), nullable=False),
        sa.Column("weight_kg", sa.Float(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_body_weights_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_body_weights")),
        sa.UniqueConstraint("user_id", "date", name=op.f("uq_body_weights_user_id_date")),
    )
    op.create_table(
        "user_section_setups",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column(
            "section",
            sa.Enum(
                "watchlist",
                "workouts",
                name="user_section_setup_section",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_user_section_setups_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("user_id", "section", name=op.f("pk_user_section_setups")),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_table("user_section_setups")
    op.drop_table("body_weights")
