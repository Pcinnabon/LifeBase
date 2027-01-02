"""one consent for an assistant

Revision ID: 5b0c7e92d4a1
Revises: e814a31b53ed
Create Date: 2027-01-02 12:00:00.000000

An assistant is let into every section or into none, so what it may do is not kept any more.
Everybody connected before agreed to less than that: they are disconnected, with the log of what
they have changed, and the members connect them anew.

A pair "one after another" wrote the name of a watched movie into the note of what comes next.
Names from TMDB may not reach an AI application and may not be kept for long, so they leave the
notes. Only a note that is that name and nothing else is emptied.
"""

import uuid
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "5b0c7e92d4a1"
down_revision: str | Sequence[str] | None = "e814a31b53ed"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _disconnect_everybody() -> None:
    op.execute("DELETE FROM assistant_actions")
    op.execute("DELETE FROM assistant_connections")


def _forget_movie_names() -> None:
    chains = sa.table("plan_chains", *_columns("id", "user_id"), sa.column("after_section"))
    items = sa.table(
        "plan_items",
        *_columns("id", "user_id"),
        *(sa.column(name) for name in ("source_section", "created_by", "title", "note")),
    )
    errands = sa.table("errands", *_columns("id"), sa.column("notes"))
    connection = op.get_bind()
    after_movies = sa.and_(
        items.c.user_id == chains.c.user_id,
        items.c.source_section == "watchlist",
        chains.c.after_section == "watchlist",
    )
    for chain_id, item_id, user_id, title in connection.execute(
        sa.select(chains.c.id, items.c.id, items.c.user_id, items.c.title)
        .select_from(chains.join(items, after_movies))
        .where(items.c.title != "")
    ).all():
        connection.execute(
            items.update()
            .where(items.c.user_id == user_id, items.c.created_by == "chain", items.c.note == title)
            .values(note="")
        )
        # The errand of a chain has this id (services/planner/preferences.py).
        connection.execute(
            errands.update()
            .where(errands.c.id == uuid.uuid5(chain_id, str(item_id)), errands.c.notes == title)
            .values(notes="")
        )


def _columns(*names: str) -> list[sa.ColumnClause[uuid.UUID]]:
    return [sa.column(name, sa.Uuid()) for name in names]


def upgrade() -> None:
    """Upgrade schema."""
    with op.batch_alter_table("assistant_connections", schema=None) as batch_op:
        batch_op.drop_column("scope")
    with op.batch_alter_table("assistant_actions", schema=None) as batch_op:
        batch_op.add_column(sa.Column("confirm", sa.String(length=40), nullable=True))
    # After the column has gone: the former release, should it still be running, can connect
    # nobody any more.
    _disconnect_everybody()
    _forget_movie_names()


def downgrade() -> None:
    """Downgrade schema."""
    # The former release reads what each one may do, and nobody has said it.
    _disconnect_everybody()
    with op.batch_alter_table("assistant_actions", schema=None) as batch_op:
        batch_op.drop_column("confirm")
    with op.batch_alter_table("assistant_connections", schema=None) as batch_op:
        batch_op.add_column(sa.Column("scope", sa.String(length=500), nullable=False))
