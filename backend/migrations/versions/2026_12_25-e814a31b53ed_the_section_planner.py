"""the section Planner

Items of the day, offers of the sections, chains, hours and the people one hands items to.
Nobody gets the section by itself.

Revision ID: e814a31b53ed
Revises: 0bfa657b2260
Create Date: 2026-12-25 05:00:46.938337

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "e814a31b53ed"
down_revision: str | Sequence[str] | None = "0bfa657b2260"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


# Table, the name of its CHECK constraint.
SECTION_TABLES = (
    ("user_sections", "user_section"),
    ("user_section_setups", "user_section_setup_section"),
)
OLD = ("watchlist", "workouts", "health")
NEW = (*OLD, "planner")


def _allow(table: str, name: str, sections: Sequence[str]) -> None:
    values = ", ".join(f"'{section}'" for section in sections)
    with op.batch_alter_table(table) as batch_op:
        batch_op.drop_constraint(name, type_="check")
        batch_op.create_check_constraint(name, f"section IN ({values})")


def upgrade() -> None:
    for table, name in SECTION_TABLES:
        _allow(table, name, NEW)
    op.create_table(
        "plan_chains",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column(
            "after_section",
            sa.Enum(
                "workouts",
                "watchlist",
                "health",
                "expenses",
                "storage",
                "errands",
                name="plan_chain_after",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column(
            "after_kind",
            sa.Enum(
                "task",
                "event",
                "routine",
                "work",
                "reminder",
                name="plan_chain_after_kind",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=True,
        ),
        sa.Column(
            "section",
            sa.Enum(
                "workouts",
                "watchlist",
                "health",
                "expenses",
                "storage",
                "errands",
                name="plan_chain_section",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("duration_min", sa.Integer(), nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_plan_chains_user_id_users"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_plan_chains")),
    )
    with op.batch_alter_table("plan_chains", schema=None) as batch_op:
        batch_op.create_index(
            "ix_plan_chains_user_id_created_at", ["user_id", "created_at"], unique=False
        )

    op.create_table(
        "plan_items",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column(
            "source_section",
            sa.Enum(
                "workouts",
                "watchlist",
                "health",
                "expenses",
                "storage",
                "errands",
                name="plan_source",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column("source_ref", sa.String(length=200), nullable=False),
        sa.Column(
            "kind",
            sa.Enum(
                "task",
                "event",
                "routine",
                "work",
                "reminder",
                name="plan_kind",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("note", sa.String(length=1000), nullable=False),
        sa.Column(
            "status",
            sa.Enum(
                "planned",
                "done",
                "skipped",
                "removed",
                name="plan_status",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column("day", sa.Date(), nullable=True),
        sa.Column("start_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("placed", sa.Boolean(), nullable=False),
        sa.Column("duration_min", sa.Integer(), nullable=False),
        sa.Column(
            "window",
            sa.Enum(
                "any",
                "morning",
                "day",
                "evening",
                name="plan_window",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column(
            "importance",
            sa.Enum(
                "low",
                "normal",
                "high",
                name="plan_importance",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column(
            "place",
            sa.Enum(
                "any", "home", "city", name="plan_place", native_enum=False, create_constraint=True
            ),
            nullable=False,
        ),
        sa.Column("due_day", sa.Date(), nullable=True),
        sa.Column("due_before_min", sa.Integer(), nullable=True),
        sa.Column("fixed_day", sa.Boolean(), nullable=False),
        sa.Column(
            "completion",
            sa.Enum(
                "plan", "section", name="plan_completion", native_enum=False, create_constraint=True
            ),
            nullable=False,
        ),
        sa.Column("link", sa.String(length=300), nullable=True),
        sa.Column(
            "created_by",
            sa.Enum(
                "member",
                "section",
                "assistant",
                name="plan_author",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column("done_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("parent_id", sa.Uuid(), nullable=True),
        sa.Column("assignee_id", sa.Uuid(), nullable=True),
        sa.Column(
            "handover",
            sa.Enum(
                "given",
                "taken",
                "declined",
                name="plan_handover",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=True,
        ),
        sa.Column("handover_note", sa.String(length=1000), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "duration_min BETWEEN 1 AND 1440", name=op.f("ck_plan_items_plan_duration_range")
        ),
        sa.CheckConstraint(
            "start_at IS NULL OR day IS NOT NULL", name=op.f("ck_plan_items_plan_start_has_day")
        ),
        sa.ForeignKeyConstraint(
            ["assignee_id"],
            ["users.id"],
            name=op.f("fk_plan_items_assignee_id_users"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["parent_id"],
            ["plan_items.id"],
            name=op.f("fk_plan_items_parent_id_plan_items"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_plan_items_user_id_users"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_plan_items")),
        sa.UniqueConstraint(
            "user_id",
            "source_section",
            "source_ref",
            name=op.f("uq_plan_items_user_id_source_section_source_ref"),
        ),
    )
    with op.batch_alter_table("plan_items", schema=None) as batch_op:
        batch_op.create_index(
            "ix_plan_items_assignee_id_status", ["assignee_id", "status"], unique=False
        )
        batch_op.create_index("ix_plan_items_parent_id", ["parent_id"], unique=False)
        batch_op.create_index("ix_plan_items_user_id_day", ["user_id", "day"], unique=False)
        batch_op.create_index(
            "ix_plan_items_user_id_start_at", ["user_id", "start_at"], unique=False
        )

    op.create_table(
        "plan_people",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("person_id", sa.Uuid(), nullable=False),
        sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "user_id <> person_id", name=op.f("ck_plan_people_plan_person_is_another")
        ),
        sa.ForeignKeyConstraint(
            ["person_id"],
            ["users.id"],
            name=op.f("fk_plan_people_person_id_users"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_plan_people_user_id_users"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_plan_people")),
        sa.UniqueConstraint("user_id", "person_id", name=op.f("uq_plan_people_user_id_person_id")),
    )
    with op.batch_alter_table("plan_people", schema=None) as batch_op:
        batch_op.create_index("ix_plan_people_person_id", ["person_id"], unique=False)

    op.create_table(
        "plan_settings",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("day_start", sa.Integer(), nullable=False),
        sa.Column("day_end", sa.Integer(), nullable=False),
        sa.Column("work_start", sa.Integer(), nullable=False),
        sa.Column("work_end", sa.Integer(), nullable=False),
        sa.Column("work_days", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "day_start >= 0 AND day_start < day_end AND day_end <= 1440",
            name=op.f("ck_plan_settings_plan_day_hours"),
        ),
        sa.CheckConstraint(
            "work_start >= 0 AND work_start < work_end AND work_end <= 1440",
            name=op.f("ck_plan_settings_plan_work_hours"),
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_plan_settings_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("user_id", name=op.f("pk_plan_settings")),
    )
    op.create_table(
        "plan_suggestions",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column(
            "source_section",
            sa.Enum(
                "workouts",
                "watchlist",
                "health",
                "expenses",
                "storage",
                "errands",
                name="plan_suggestion_source",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column("source_ref", sa.String(length=200), nullable=False),
        sa.Column(
            "kind",
            sa.Enum(
                "task",
                "event",
                "routine",
                "work",
                "reminder",
                name="plan_suggestion_kind",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("note", sa.String(length=1000), nullable=False),
        sa.Column("day", sa.Date(), nullable=True),
        sa.Column("start_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("duration_min", sa.Integer(), nullable=False),
        sa.Column(
            "place",
            sa.Enum(
                "any",
                "home",
                "city",
                name="plan_suggestion_place",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column("link", sa.String(length=300), nullable=True),
        sa.Column(
            "status",
            sa.Enum(
                "waiting",
                "accepted",
                "rejected",
                name="plan_suggestion_status",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_plan_suggestions_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_plan_suggestions")),
        sa.UniqueConstraint(
            "user_id",
            "source_section",
            "source_ref",
            name=op.f("uq_plan_suggestions_user_id_source_section_source_ref"),
        ),
    )
    with op.batch_alter_table("plan_suggestions", schema=None) as batch_op:
        batch_op.create_index(
            "ix_plan_suggestions_user_id_status", ["user_id", "status"], unique=False
        )


def downgrade() -> None:
    """The plans are deleted; the records of the other sections stay."""
    for table, name in SECTION_TABLES:
        rows = sa.table(table, sa.column("section", sa.String))
        op.execute(sa.delete(rows).where(rows.c.section == "planner"))
        _allow(table, name, OLD)
    with op.batch_alter_table("plan_suggestions", schema=None) as batch_op:
        batch_op.drop_index("ix_plan_suggestions_user_id_status")

    op.drop_table("plan_suggestions")
    op.drop_table("plan_settings")
    with op.batch_alter_table("plan_people", schema=None) as batch_op:
        batch_op.drop_index("ix_plan_people_person_id")

    op.drop_table("plan_people")
    with op.batch_alter_table("plan_items", schema=None) as batch_op:
        batch_op.drop_index("ix_plan_items_user_id_start_at")
        batch_op.drop_index("ix_plan_items_user_id_day")
        batch_op.drop_index("ix_plan_items_parent_id")
        batch_op.drop_index("ix_plan_items_assignee_id_status")

    op.drop_table("plan_items")
    with op.batch_alter_table("plan_chains", schema=None) as batch_op:
        batch_op.drop_index("ix_plan_chains_user_id_created_at")

    op.drop_table("plan_chains")
