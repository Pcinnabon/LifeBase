"""workout program order

Revision ID: b555af46c93e
Revises: 8649efa812ac
Create Date: 2026-12-19 13:09:25.618539

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "b555af46c93e"
down_revision: str | Sequence[str] | None = "8649efa812ac"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column(
            "workout_program_order", sa.JSON(), server_default=sa.text("'[]'"), nullable=False
        ),
    )


def downgrade() -> None:
    op.drop_column("users", "workout_program_order")
