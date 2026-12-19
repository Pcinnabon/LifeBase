"""Track the time of title status changes separately from edits."""

import sqlalchemy as sa
from alembic import op

revision = "8649efa812ac"
down_revision = "d8c268bd04bb"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Historical transitions have no known timestamp."""
    op.add_column("titles", sa.Column("status_changed_at", sa.DateTime(timezone=True)))
    op.create_index(
        "ix_titles_list_status_changed", "titles", ["watchlist_id", "status", "status_changed_at"]
    )
    op.drop_index("ix_titles_watchlist_id_status", table_name="titles")


def downgrade() -> None:
    op.create_index("ix_titles_watchlist_id_status", "titles", ["watchlist_id", "status"])
    op.drop_index("ix_titles_list_status_changed", table_name="titles")
    op.drop_column("titles", "status_changed_at")
