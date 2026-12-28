"""friends

Members who know each other in every section: one row for two people.

Revision ID: 7d2b94e1a6f0
Revises: c41f7e90b5d2
Create Date: 2026-12-27 16:31:23.867030

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "7d2b94e1a6f0"
down_revision: str | Sequence[str] | None = "c41f7e90b5d2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "friendships",
        sa.Column("first_id", sa.Uuid(), nullable=False),
        sa.Column("second_id", sa.Uuid(), nullable=False),
        sa.Column("asked_by", sa.Uuid(), nullable=False),
        sa.Column("asked_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("times", sa.Integer(), nullable=False),
        sa.Column("counted_from", sa.DateTime(timezone=True), nullable=False),
        sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("first_id < second_id", name=op.f("ck_friendships_in_order")),
        sa.CheckConstraint(
            "accepted_at IS NULL OR closed_at IS NULL",
            name=op.f("ck_friendships_friends_or_closed"),
        ),
        sa.ForeignKeyConstraint(
            ["asked_by"],
            ["users.id"],
            name=op.f("fk_friendships_asked_by_users"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["first_id"],
            ["users.id"],
            name=op.f("fk_friendships_first_id_users"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["second_id"],
            ["users.id"],
            name=op.f("fk_friendships_second_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("first_id", "second_id", name=op.f("pk_friendships")),
    )
    with op.batch_alter_table("friendships") as batch_op:
        batch_op.create_index(batch_op.f("ix_friendships_asked_by"), ["asked_by"])
        batch_op.create_index(batch_op.f("ix_friendships_second_id"), ["second_id"])


def downgrade() -> None:
    with op.batch_alter_table("friendships") as batch_op:
        batch_op.drop_index(batch_op.f("ix_friendships_second_id"))
        batch_op.drop_index(batch_op.f("ix_friendships_asked_by"))

    op.drop_table("friendships")
