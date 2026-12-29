"""the section Personal

Errands, what repeats, steps, labels and templates; the new section is
allowed in the lists of sections.

Revision ID: 01aef5aa3cde
Revises: c83f5a1d6e40
Create Date: 2026-12-29 05:30:52.503668

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "01aef5aa3cde"
down_revision: str | Sequence[str] | None = "c83f5a1d6e40"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


# Table and the name of its CHECK constraint.
SECTION_TABLES = (
    ("user_sections", "user_section"),
    ("user_section_setups", "user_section_setup_section"),
)
OLD = ("watchlist", "workouts", "health", "expenses", "storage")
NEW = (*OLD, "personal")


def _allow(table: str, name: str, sections: Sequence[str]) -> None:
    values = ", ".join(f"'{section}'" for section in sections)
    with op.batch_alter_table(table) as batch_op:
        batch_op.drop_constraint(name, type_="check")
        batch_op.create_check_constraint(name, f"section IN ({values})")


def upgrade() -> None:
    for table, name in SECTION_TABLES:
        _allow(table, name, NEW)
    op.create_table(
        "errand_labels",
        sa.Column("owner_user_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=40), nullable=False),
        sa.Column("icon", sa.String(length=20), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["owner_user_id"],
            ["users.id"],
            name=op.f("fk_errand_labels_owner_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_errand_labels")),
    )
    with op.batch_alter_table("errand_labels", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_errand_labels_owner_user_id"), ["owner_user_id"], unique=False
        )

    op.create_table(
        "errand_series",
        sa.Column("owner_user_id", sa.Uuid(), nullable=False),
        sa.Column("rrule", sa.String(length=120), nullable=True),
        sa.Column("after_days", sa.Integer(), nullable=True),
        sa.Column("starts_on", sa.Date(), nullable=False),
        sa.Column("until", sa.Date(), nullable=True),
        sa.Column("content", sa.JSON(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["owner_user_id"],
            ["users.id"],
            name=op.f("fk_errand_series_owner_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_errand_series")),
    )
    with op.batch_alter_table("errand_series", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_errand_series_owner_user_id"), ["owner_user_id"], unique=False
        )

    op.create_table(
        "errand_templates",
        sa.Column("owner_user_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("content", sa.JSON(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["owner_user_id"],
            ["users.id"],
            name=op.f("fk_errand_templates_owner_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_errand_templates")),
    )
    with op.batch_alter_table("errand_templates", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_errand_templates_owner_user_id"), ["owner_user_id"], unique=False
        )

    op.create_table(
        "errands",
        sa.Column("owner_user_id", sa.Uuid(), nullable=False),
        sa.Column("assignee_user_id", sa.Uuid(), nullable=True),
        sa.Column("accepted", sa.Boolean(), server_default=sa.text("0"), nullable=False),
        sa.Column("declined_by", sa.Uuid(), nullable=True),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("notes", sa.String(length=2000), nullable=False),
        sa.Column(
            "importance",
            sa.Enum(
                "low",
                "normal",
                "high",
                name="errand_importance",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column(
            "status",
            sa.Enum(
                "open",
                "done",
                "skipped",
                "missed",
                name="errand_status",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column("on_date", sa.Date(), nullable=True),
        sa.Column("at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("deadline", sa.Boolean(), server_default=sa.text("0"), nullable=False),
        sa.Column("series_id", sa.Uuid(), nullable=True),
        sa.Column("occurs_on", sa.Date(), nullable=True),
        sa.Column(
            "origin",
            sa.Enum(
                "user", "assistant", name="errand_origin", native_enum=False, create_constraint=True
            ),
            nullable=False,
        ),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("closed_by", sa.Uuid(), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["assignee_user_id"],
            ["users.id"],
            name=op.f("fk_errands_assignee_user_id_users"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["closed_by"],
            ["users.id"],
            name=op.f("fk_errands_closed_by_users"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["declined_by"],
            ["users.id"],
            name=op.f("fk_errands_declined_by_users"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["owner_user_id"],
            ["users.id"],
            name=op.f("fk_errands_owner_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["series_id"],
            ["errand_series.id"],
            name=op.f("fk_errands_series_id_errand_series"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_errands")),
    )
    with op.batch_alter_table("errands", schema=None) as batch_op:
        batch_op.create_index(
            "ix_errands_assignee_user_id_status", ["assignee_user_id", "status"], unique=False
        )
        batch_op.create_index(batch_op.f("ix_errands_closed_by"), ["closed_by"], unique=False)
        batch_op.create_index(batch_op.f("ix_errands_declined_by"), ["declined_by"], unique=False)
        batch_op.create_index(
            "ix_errands_owner_user_id_status_on_date",
            ["owner_user_id", "status", "on_date"],
            unique=False,
        )
        batch_op.create_index(batch_op.f("ix_errands_series_id"), ["series_id"], unique=False)

    op.create_table(
        "errand_label_links",
        sa.Column("errand_id", sa.Uuid(), nullable=False),
        sa.Column("label_id", sa.Uuid(), nullable=False),
        sa.ForeignKeyConstraint(
            ["errand_id"],
            ["errands.id"],
            name=op.f("fk_errand_label_links_errand_id_errands"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["label_id"],
            ["errand_labels.id"],
            name=op.f("fk_errand_label_links_label_id_errand_labels"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("errand_id", "label_id", name=op.f("pk_errand_label_links")),
    )
    with op.batch_alter_table("errand_label_links", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_errand_label_links_label_id"), ["label_id"], unique=False
        )

    op.create_table(
        "errand_steps",
        sa.Column("errand_id", sa.Uuid(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("text", sa.String(length=200), nullable=False),
        sa.Column("done", sa.Boolean(), server_default=sa.text("0"), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["errand_id"],
            ["errands.id"],
            name=op.f("fk_errand_steps_errand_id_errands"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_errand_steps")),
    )
    with op.batch_alter_table("errand_steps", schema=None) as batch_op:
        batch_op.create_index(batch_op.f("ix_errand_steps_errand_id"), ["errand_id"], unique=False)


def downgrade() -> None:
    with op.batch_alter_table("errand_steps", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_errand_steps_errand_id"))

    op.drop_table("errand_steps")
    with op.batch_alter_table("errand_label_links", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_errand_label_links_label_id"))

    op.drop_table("errand_label_links")
    with op.batch_alter_table("errands", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_errands_series_id"))
        batch_op.drop_index("ix_errands_owner_user_id_status_on_date")
        batch_op.drop_index(batch_op.f("ix_errands_declined_by"))
        batch_op.drop_index(batch_op.f("ix_errands_closed_by"))
        batch_op.drop_index("ix_errands_assignee_user_id_status")

    op.drop_table("errands")
    with op.batch_alter_table("errand_templates", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_errand_templates_owner_user_id"))

    op.drop_table("errand_templates")
    with op.batch_alter_table("errand_series", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_errand_series_owner_user_id"))

    op.drop_table("errand_series")
    with op.batch_alter_table("errand_labels", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_errand_labels_owner_user_id"))

    op.drop_table("errand_labels")
    for table, name in SECTION_TABLES:
        rows = sa.table(table, sa.column("section", sa.String))
        op.execute(sa.delete(rows).where(rows.c.section == "personal"))
        _allow(table, name, OLD)
