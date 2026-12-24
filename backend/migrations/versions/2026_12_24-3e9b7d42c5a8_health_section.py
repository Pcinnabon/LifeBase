"""the section Health

Body weight and its goal move from Workouts to a section of their own. Whoever has a weight
or a goal gets the section turned on, with its first use done: no weight is out of sight.

Revision ID: 3e9b7d42c5a8
Revises: 6c1f0a9e27d4
Create Date: 2026-12-24 21:00:00.000000

"""

from collections.abc import Sequence
from datetime import UTC, datetime

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "3e9b7d42c5a8"
down_revision: str | Sequence[str] | None = "6c1f0a9e27d4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Table, the name of its CHECK constraint, its column with the moment.
SECTION_TABLES = (
    ("user_sections", "user_section", "created_at"),
    ("user_section_setups", "user_section_setup_section", "completed_at"),
)
OLD = ("watchlist", "workouts")
NEW = (*OLD, "health")

weights = sa.table("body_weights", sa.column("user_id", sa.Uuid))
goals = sa.table("body_weight_goals", sa.column("user_id", sa.Uuid))


def _allow(table: str, name: str, sections: Sequence[str]) -> None:
    values = ", ".join(f"'{section}'" for section in sections)
    with op.batch_alter_table(table) as batch_op:
        batch_op.drop_constraint(name, type_="check")
        batch_op.create_check_constraint(name, f"section IN ({values})")


def _rows(table: str, moment: str) -> sa.TableClause:
    return sa.table(
        table,
        sa.column("user_id", sa.Uuid),
        sa.column("section", sa.String),
        sa.column(moment, sa.DateTime(timezone=True)),
    )


def upgrade() -> None:
    members = sa.union(sa.select(weights.c.user_id), sa.select(goals.c.user_id)).subquery()
    now = sa.literal(datetime.now(UTC), sa.DateTime(timezone=True))
    for table, name, moment in SECTION_TABLES:
        _allow(table, name, NEW)
        rows = _rows(table, moment)
        op.execute(
            sa.insert(rows).from_select(
                ["user_id", "section", moment],
                sa.select(members.c.user_id, sa.literal("health"), now),
            )
        )


def downgrade() -> None:
    """The weights and goals stay; Workouts shows them again."""
    for table, name, moment in SECTION_TABLES:
        rows = _rows(table, moment)
        op.execute(sa.delete(rows).where(rows.c.section == "health"))
        _allow(table, name, OLD)
