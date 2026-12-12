"""several active programs

Revision ID: a7de65538351
Revises: dc67e77622af
Create Date: 2026-12-13 01:47:26.240160

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "a7de65538351"
down_revision: str | Sequence[str] | None = "dc67e77622af"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """A member may train by several active programs at once."""
    with op.batch_alter_table("programs", schema=None) as batch_op:
        batch_op.drop_index(
            "uq_programs_one_active_per_user",
            sqlite_where=sa.text("status = 'active'"),
            postgresql_where=sa.text("status = 'active'"),
        )


def downgrade() -> None:
    """Fails while a member has more than one active program: archive the extra ones
    first."""
    with op.batch_alter_table("programs", schema=None) as batch_op:
        batch_op.create_index(
            "uq_programs_one_active_per_user",
            ["user_id"],
            unique=True,
            sqlite_where=sa.text("status = 'active'"),
            postgresql_where=sa.text("status = 'active'"),
        )
