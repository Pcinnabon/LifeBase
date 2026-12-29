"""the section Storage

Tables of households, of what they keep, buy and cook; the new section is allowed in the
lists of sections.

Revision ID: c41f7e90b5d2
Revises: 951d84a604ae
Create Date: 2026-12-26 06:50:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "c41f7e90b5d2"
down_revision: str | Sequence[str] | None = "951d84a604ae"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


# Table and the name of its CHECK constraint.
SECTION_TABLES = (
    ("user_sections", "user_section"),
    ("user_section_setups", "user_section_setup_section"),
)
OLD = ("watchlist", "workouts", "health", "expenses")
NEW = (*OLD, "storage")


def _allow(table: str, name: str, sections: Sequence[str]) -> None:
    values = ", ".join(f"'{section}'" for section in sections)
    with op.batch_alter_table(table) as batch_op:
        batch_op.drop_constraint(name, type_="check")
        batch_op.create_check_constraint(name, f"section IN ({values})")


def upgrade() -> None:
    for table, name in SECTION_TABLES:
        _allow(table, name, NEW)
    op.create_table(
        "households",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_households")),
    )
    op.create_table(
        "household_invites",
        sa.Column("household_id", sa.Uuid(), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["created_by"],
            ["users.id"],
            name=op.f("fk_household_invites_created_by_users"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["household_id"],
            ["households.id"],
            name=op.f("fk_household_invites_household_id_households"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_household_invites")),
        sa.UniqueConstraint("token_hash", name=op.f("uq_household_invites_token_hash")),
    )
    with op.batch_alter_table("household_invites", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_household_invites_created_by"), ["created_by"], unique=False
        )
        batch_op.create_index(
            batch_op.f("ix_household_invites_household_id"), ["household_id"], unique=False
        )

    op.create_table(
        "household_members",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("household_id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["household_id"],
            ["households.id"],
            name=op.f("fk_household_members_household_id_households"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_household_members_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("user_id", name=op.f("pk_household_members")),
    )
    with op.batch_alter_table("household_members", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_household_members_household_id"), ["household_id"], unique=False
        )

    op.create_table(
        "recipes",
        sa.Column("household_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=150), nullable=False),
        sa.Column("portions", sa.Integer(), nullable=False),
        sa.Column("minutes", sa.Integer(), nullable=True),
        sa.Column("text", sa.String(length=5000), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["household_id"],
            ["households.id"],
            name=op.f("fk_recipes_household_id_households"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_recipes")),
    )
    with op.batch_alter_table("recipes", schema=None) as batch_op:
        batch_op.create_index(
            "ix_recipes_household_id_name", ["household_id", "name"], unique=False
        )

    op.create_table(
        "stock_skips",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("key", sa.String(length=250), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_stock_skips_user_id_users"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_stock_skips")),
        sa.UniqueConstraint("user_id", "key", name=op.f("uq_stock_skips_user_id_key")),
    )
    op.create_table(
        "storage_categories",
        sa.Column("household_id", sa.Uuid(), nullable=False),
        sa.Column("code", sa.String(length=30), nullable=True),
        sa.Column("name", sa.String(length=50), nullable=True),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["household_id"],
            ["households.id"],
            name=op.f("fk_storage_categories_household_id_households"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_storage_categories")),
        sa.UniqueConstraint(
            "household_id", "code", name=op.f("uq_storage_categories_household_id_code")
        ),
    )
    op.create_table(
        "meals",
        sa.Column("household_id", sa.Uuid(), nullable=False),
        sa.Column("recipe_id", sa.Uuid(), nullable=False),
        sa.Column("date", sa.Date(), nullable=False),
        sa.Column("portions", sa.Integer(), nullable=False),
        sa.Column("cooked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["household_id"],
            ["households.id"],
            name=op.f("fk_meals_household_id_households"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["recipe_id"],
            ["recipes.id"],
            name=op.f("fk_meals_recipe_id_recipes"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_meals")),
    )
    with op.batch_alter_table("meals", schema=None) as batch_op:
        batch_op.create_index("ix_meals_household_id_date", ["household_id", "date"], unique=False)
        batch_op.create_index(batch_op.f("ix_meals_recipe_id"), ["recipe_id"], unique=False)

    op.create_table(
        "stock_items",
        sa.Column("household_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("category_id", sa.Uuid(), nullable=True),
        sa.Column(
            "unit",
            sa.Enum("pcs", "g", "ml", name="stock_unit", native_enum=False, create_constraint=True),
            nullable=True,
        ),
        sa.Column("minimum", sa.Integer(), nullable=True),
        sa.Column("pack", sa.Integer(), nullable=True),
        sa.Column("shelf_days", sa.Integer(), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["category_id"],
            ["storage_categories.id"],
            name=op.f("fk_stock_items_category_id_storage_categories"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["household_id"],
            ["households.id"],
            name=op.f("fk_stock_items_household_id_households"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_stock_items")),
    )
    with op.batch_alter_table("stock_items", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_stock_items_category_id"), ["category_id"], unique=False
        )
        batch_op.create_index(
            "ix_stock_items_household_id_name", ["household_id", "name"], unique=False
        )

    op.create_table(
        "recipe_ingredients",
        sa.Column("recipe_id", sa.Uuid(), nullable=False),
        sa.Column("item_id", sa.Uuid(), nullable=False),
        sa.Column("amount", sa.Integer(), nullable=True),
        sa.Column("optional", sa.Boolean(), server_default=sa.text("0"), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["item_id"],
            ["stock_items.id"],
            name=op.f("fk_recipe_ingredients_item_id_stock_items"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["recipe_id"],
            ["recipes.id"],
            name=op.f("fk_recipe_ingredients_recipe_id_recipes"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_recipe_ingredients")),
        sa.UniqueConstraint(
            "recipe_id", "item_id", name=op.f("uq_recipe_ingredients_recipe_id_item_id")
        ),
    )
    with op.batch_alter_table("recipe_ingredients", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_recipe_ingredients_item_id"), ["item_id"], unique=False
        )

    op.create_table(
        "shopping_rows",
        sa.Column("household_id", sa.Uuid(), nullable=False),
        sa.Column("item_id", sa.Uuid(), nullable=True),
        sa.Column("text", sa.String(length=100), nullable=True),
        sa.Column("by_hand", sa.Boolean(), server_default=sa.text("0"), nullable=False),
        sa.Column("amount", sa.Integer(), nullable=True),
        sa.Column("checked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("hidden_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["household_id"],
            ["households.id"],
            name=op.f("fk_shopping_rows_household_id_households"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["item_id"],
            ["stock_items.id"],
            name=op.f("fk_shopping_rows_item_id_stock_items"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_shopping_rows")),
        sa.UniqueConstraint(
            "household_id", "item_id", name=op.f("uq_shopping_rows_household_id_item_id")
        ),
    )
    with op.batch_alter_table("shopping_rows", schema=None) as batch_op:
        batch_op.create_index(batch_op.f("ix_shopping_rows_item_id"), ["item_id"], unique=False)

    op.create_table(
        "stock_aliases",
        sa.Column("household_id", sa.Uuid(), nullable=False),
        sa.Column("item_id", sa.Uuid(), nullable=False),
        sa.Column("key", sa.String(length=250), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("pack", sa.Integer(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["household_id"],
            ["households.id"],
            name=op.f("fk_stock_aliases_household_id_households"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["item_id"],
            ["stock_items.id"],
            name=op.f("fk_stock_aliases_item_id_stock_items"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_stock_aliases")),
        sa.UniqueConstraint("household_id", "key", name=op.f("uq_stock_aliases_household_id_key")),
    )
    with op.batch_alter_table("stock_aliases", schema=None) as batch_op:
        batch_op.create_index(batch_op.f("ix_stock_aliases_item_id"), ["item_id"], unique=False)

    op.create_table(
        "storage_receipt_rows",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("receipt_id", sa.Uuid(), nullable=False),
        sa.Column("receipt_item_id", sa.Uuid(), nullable=False),
        sa.Column("quantity", sa.Float(), nullable=False),
        sa.Column(
            "state",
            sa.Enum(
                "open",
                "added",
                "skipped",
                name="receipt_row_state",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["receipt_id"],
            ["expense_receipts.id"],
            name=op.f("fk_storage_receipt_rows_receipt_id_expense_receipts"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["receipt_item_id"],
            ["expense_receipt_items.id"],
            name=op.f("fk_storage_receipt_rows_receipt_item_id_expense_receipt_items"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_storage_receipt_rows_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_storage_receipt_rows")),
        sa.UniqueConstraint(
            "receipt_item_id", name=op.f("uq_storage_receipt_rows_receipt_item_id")
        ),
    )
    with op.batch_alter_table("storage_receipt_rows", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_storage_receipt_rows_receipt_id"), ["receipt_id"], unique=False
        )
        batch_op.create_index(
            "ix_storage_receipt_rows_user_id_state", ["user_id", "state"], unique=False
        )

    op.create_table(
        "stock_movements",
        sa.Column("household_id", sa.Uuid(), nullable=False),
        sa.Column("item_id", sa.Uuid(), nullable=False),
        sa.Column("delta", sa.Integer(), nullable=True),
        sa.Column(
            "level",
            sa.Enum(
                "enough",
                "low",
                "none",
                name="stock_level",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=True,
        ),
        sa.Column(
            "reason",
            sa.Enum(
                "receipt",
                "manual",
                "shopping",
                "recipe",
                "inventory",
                "scan",
                name="movement_reason",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column("pack", sa.Integer(), nullable=True),
        sa.Column("date", sa.Date(), nullable=False),
        sa.Column("expires_on", sa.Date(), nullable=True),
        sa.Column("member_id", sa.Uuid(), nullable=True),
        sa.Column("receipt_row_id", sa.Uuid(), nullable=True),
        sa.Column("confirmed_row_id", sa.Uuid(), nullable=True),
        sa.Column("meal_id", sa.Uuid(), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["confirmed_row_id"],
            ["storage_receipt_rows.id"],
            name=op.f("fk_stock_movements_confirmed_row_id_storage_receipt_rows"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["household_id"],
            ["households.id"],
            name=op.f("fk_stock_movements_household_id_households"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["item_id"],
            ["stock_items.id"],
            name=op.f("fk_stock_movements_item_id_stock_items"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["meal_id"],
            ["meals.id"],
            name=op.f("fk_stock_movements_meal_id_meals"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["member_id"],
            ["users.id"],
            name=op.f("fk_stock_movements_member_id_users"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["receipt_row_id"],
            ["storage_receipt_rows.id"],
            name=op.f("fk_stock_movements_receipt_row_id_storage_receipt_rows"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_stock_movements")),
        sa.UniqueConstraint("receipt_row_id", name=op.f("uq_stock_movements_receipt_row_id")),
    )
    with op.batch_alter_table("stock_movements", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_stock_movements_confirmed_row_id"), ["confirmed_row_id"], unique=False
        )
        batch_op.create_index(
            "ix_stock_movements_household_id_created_at",
            ["household_id", "created_at"],
            unique=False,
        )
        batch_op.create_index(
            "ix_stock_movements_item_id_created_at", ["item_id", "created_at"], unique=False
        )
        batch_op.create_index(batch_op.f("ix_stock_movements_meal_id"), ["meal_id"], unique=False)
        batch_op.create_index(
            batch_op.f("ix_stock_movements_member_id"), ["member_id"], unique=False
        )


def downgrade() -> None:
    with op.batch_alter_table("stock_movements", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_stock_movements_member_id"))
        batch_op.drop_index(batch_op.f("ix_stock_movements_meal_id"))
        batch_op.drop_index("ix_stock_movements_item_id_created_at")
        batch_op.drop_index("ix_stock_movements_household_id_created_at")
        batch_op.drop_index(batch_op.f("ix_stock_movements_confirmed_row_id"))

    op.drop_table("stock_movements")
    with op.batch_alter_table("storage_receipt_rows", schema=None) as batch_op:
        batch_op.drop_index("ix_storage_receipt_rows_user_id_state")
        batch_op.drop_index(batch_op.f("ix_storage_receipt_rows_receipt_id"))

    op.drop_table("storage_receipt_rows")
    with op.batch_alter_table("stock_aliases", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_stock_aliases_item_id"))

    op.drop_table("stock_aliases")
    with op.batch_alter_table("shopping_rows", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_shopping_rows_item_id"))

    op.drop_table("shopping_rows")
    with op.batch_alter_table("recipe_ingredients", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_recipe_ingredients_item_id"))

    op.drop_table("recipe_ingredients")
    with op.batch_alter_table("stock_items", schema=None) as batch_op:
        batch_op.drop_index("ix_stock_items_household_id_name")
        batch_op.drop_index(batch_op.f("ix_stock_items_category_id"))

    op.drop_table("stock_items")
    with op.batch_alter_table("meals", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_meals_recipe_id"))
        batch_op.drop_index("ix_meals_household_id_date")

    op.drop_table("meals")
    op.drop_table("storage_categories")
    op.drop_table("stock_skips")
    with op.batch_alter_table("recipes", schema=None) as batch_op:
        batch_op.drop_index("ix_recipes_household_id_name")

    op.drop_table("recipes")
    with op.batch_alter_table("household_members", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_household_members_household_id"))

    op.drop_table("household_members")
    with op.batch_alter_table("household_invites", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_household_invites_household_id"))
        batch_op.drop_index(batch_op.f("ix_household_invites_created_by"))

    op.drop_table("household_invites")
    op.drop_table("households")
    for table, name in SECTION_TABLES:
        rows = sa.table(table, sa.column("section", sa.String))
        op.execute(sa.delete(rows).where(rows.c.section == "storage"))
        _allow(table, name, OLD)
