"""the section Expenses

Tables of statements, transactions, receipts, products, categories and what the section
learns; the new section is allowed in the lists of sections.

Revision ID: 951d84a604ae
Revises: 683a7cb7a7a6
Create Date: 2026-12-25 18:39:50.136499

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "951d84a604ae"
down_revision: str | Sequence[str] | None = "683a7cb7a7a6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


# Table and the name of its CHECK constraint.
SECTION_TABLES = (
    ("user_sections", "user_section"),
    ("user_section_setups", "user_section_setup_section"),
)
OLD = ("watchlist", "workouts", "health")
NEW = (*OLD, "expenses")


def _allow(table: str, name: str, sections: Sequence[str]) -> None:
    values = ", ".join(f"'{section}'" for section in sections)
    with op.batch_alter_table(table) as batch_op:
        batch_op.drop_constraint(name, type_="check")
        batch_op.create_check_constraint(name, f"section IN ({values})")


def upgrade() -> None:
    for table, name in SECTION_TABLES:
        _allow(table, name, NEW)
    op.create_table(
        "expense_accounts",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("bank", sa.String(length=30), nullable=False),
        sa.Column("last_digits", sa.String(length=4), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_expense_accounts_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_expense_accounts")),
        sa.UniqueConstraint(
            "user_id",
            "bank",
            "last_digits",
            name=op.f("uq_expense_accounts_user_id_bank_last_digits"),
        ),
    )
    op.create_table(
        "expense_banks",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=60), nullable=False),
        sa.Column("template", sa.JSON(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_expense_banks_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_expense_banks")),
    )
    with op.batch_alter_table("expense_banks", schema=None) as batch_op:
        batch_op.create_index(batch_op.f("ix_expense_banks_user_id"), ["user_id"], unique=False)

    op.create_table(
        "expense_categories",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("code", sa.String(length=30), nullable=True),
        sa.Column("name", sa.String(length=50), nullable=True),
        sa.Column("icon", sa.String(length=30), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("limit_minor", sa.BigInteger(), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_expense_categories_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_expense_categories")),
        sa.UniqueConstraint("user_id", "code", name=op.f("uq_expense_categories_user_id_code")),
    )
    op.create_table(
        "expense_products",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=True),
        sa.Column("category_id", sa.Uuid(), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["category_id"],
            ["expense_categories.id"],
            name=op.f("fk_expense_products_category_id_expense_categories"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_expense_products_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_expense_products")),
    )
    with op.batch_alter_table("expense_products", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_expense_products_category_id"), ["category_id"], unique=False
        )
        batch_op.create_index("ix_expense_products_user_id_name", ["user_id", "name"], unique=False)

    op.create_table(
        "expense_rules",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("key", sa.String(length=250), nullable=False),
        sa.Column(
            "about",
            sa.Enum(
                "merchant",
                "person",
                "sender",
                "cash",
                "operation",
                name="expense_rule_about",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column(
            "kind",
            sa.Enum(
                "expense",
                "income",
                "transfer",
                "refund",
                name="expense_rule_kind",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column("category_id", sa.Uuid(), nullable=True),
        sa.Column("answered_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("answer_id", sa.Uuid(), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["category_id"],
            ["expense_categories.id"],
            name=op.f("fk_expense_rules_category_id_expense_categories"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_expense_rules_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_expense_rules")),
        sa.UniqueConstraint("user_id", "key", name=op.f("uq_expense_rules_user_id_key")),
    )
    with op.batch_alter_table("expense_rules", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_expense_rules_category_id"), ["category_id"], unique=False
        )

    op.create_table(
        "expense_statements",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("account_id", sa.Uuid(), nullable=False),
        sa.Column("period_first", sa.Date(), nullable=True),
        sa.Column("period_last", sa.Date(), nullable=True),
        sa.Column("added", sa.Integer(), nullable=False),
        sa.Column("repeated", sa.Integer(), nullable=False),
        sa.Column("unread", sa.Integer(), nullable=False),
        sa.Column("gap_minor", sa.BigInteger(), nullable=True),
        sa.Column("currency", sa.String(length=3), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["account_id"],
            ["expense_accounts.id"],
            name=op.f("fk_expense_statements_account_id_expense_accounts"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_expense_statements_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_expense_statements")),
    )
    with op.batch_alter_table("expense_statements", schema=None) as batch_op:
        batch_op.create_index(
            "ix_expense_statements_user_id_created_at", ["user_id", "created_at"], unique=False
        )
        batch_op.create_index(
            "ix_expense_statements_user_id_period_last", ["user_id", "period_last"], unique=False
        )

    op.create_table(
        "expense_product_aliases",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("product_id", sa.Uuid(), nullable=False),
        sa.Column("key", sa.String(length=250), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["product_id"],
            ["expense_products.id"],
            name=op.f("fk_expense_product_aliases_product_id_expense_products"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_expense_product_aliases_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_expense_product_aliases")),
        sa.UniqueConstraint("user_id", "key", name=op.f("uq_expense_product_aliases_user_id_key")),
    )
    with op.batch_alter_table("expense_product_aliases", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_expense_product_aliases_product_id"), ["product_id"], unique=False
        )

    op.create_table(
        "expense_transactions",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("account_id", sa.Uuid(), nullable=True),
        sa.Column("statement_id", sa.Uuid(), nullable=True),
        sa.Column("category_id", sa.Uuid(), nullable=True),
        sa.Column("product_id", sa.Uuid(), nullable=True),
        sa.Column("date", sa.Date(), nullable=False),
        sa.Column("amount_minor", sa.BigInteger(), nullable=False),
        sa.Column("currency", sa.String(length=3), nullable=False),
        sa.Column(
            "kind",
            sa.Enum(
                "expense",
                "income",
                "transfer",
                "refund",
                name="expense_kind",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column(
            "source",
            sa.Enum(
                "statement",
                "receipt",
                "manual",
                name="expense_source",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=False,
        ),
        sa.Column(
            "review",
            sa.Enum(
                "merchant",
                "person",
                "sender",
                "cash",
                "operation",
                name="expense_review",
                native_enum=False,
                create_constraint=True,
            ),
            nullable=True,
        ),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("key", sa.String(length=250), nullable=True),
        sa.Column("details", sa.String(length=1000), nullable=True),
        sa.Column("note", sa.String(length=500), nullable=True),
        sa.Column("pending", sa.Boolean(), server_default=sa.text("0"), nullable=False),
        sa.Column("cash", sa.Boolean(), server_default=sa.text("0"), nullable=False),
        sa.Column("fingerprint", sa.String(length=64), nullable=True),
        sa.Column("answer_id", sa.Uuid(), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["account_id"],
            ["expense_accounts.id"],
            name=op.f("fk_expense_transactions_account_id_expense_accounts"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["category_id"],
            ["expense_categories.id"],
            name=op.f("fk_expense_transactions_category_id_expense_categories"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["product_id"],
            ["expense_products.id"],
            name=op.f("fk_expense_transactions_product_id_expense_products"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["statement_id"],
            ["expense_statements.id"],
            name=op.f("fk_expense_transactions_statement_id_expense_statements"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_expense_transactions_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_expense_transactions")),
        sa.UniqueConstraint(
            "user_id", "fingerprint", name=op.f("uq_expense_transactions_user_id_fingerprint")
        ),
    )
    with op.batch_alter_table("expense_transactions", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_expense_transactions_category_id"), ["category_id"], unique=False
        )
        batch_op.create_index(
            batch_op.f("ix_expense_transactions_product_id"), ["product_id"], unique=False
        )
        batch_op.create_index(
            batch_op.f("ix_expense_transactions_statement_id"), ["statement_id"], unique=False
        )
        batch_op.create_index(
            "ix_expense_transactions_user_id_answer_id", ["user_id", "answer_id"], unique=False
        )
        batch_op.create_index(
            "ix_expense_transactions_user_id_date", ["user_id", "date"], unique=False
        )
        batch_op.create_index(
            "ix_expense_transactions_user_id_key", ["user_id", "key"], unique=False
        )
        batch_op.create_index(
            "ix_expense_transactions_user_id_review", ["user_id", "review"], unique=False
        )

    op.create_table(
        "expense_receipts",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("transaction_id", sa.Uuid(), nullable=False),
        sa.Column("register_number", sa.String(length=20), nullable=True),
        sa.Column("fiscal_sign", sa.String(length=20), nullable=True),
        sa.Column("seller", sa.String(length=200), nullable=False),
        sa.Column("seller_bin", sa.String(length=12), nullable=True),
        sa.Column("address", sa.String(length=300), nullable=True),
        sa.Column("date", sa.Date(), nullable=False),
        sa.Column("time", sa.String(length=5), nullable=True),
        sa.Column("total_minor", sa.BigInteger(), nullable=False),
        sa.Column("currency", sa.String(length=3), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["transaction_id"],
            ["expense_transactions.id"],
            name=op.f("fk_expense_receipts_transaction_id_expense_transactions"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_expense_receipts_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_expense_receipts")),
        sa.UniqueConstraint("transaction_id", name=op.f("uq_expense_receipts_transaction_id")),
        sa.UniqueConstraint(
            "user_id",
            "register_number",
            "fiscal_sign",
            name=op.f("uq_expense_receipts_user_id_register_number_fiscal_sign"),
        ),
    )
    op.create_table(
        "expense_receipt_items",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("receipt_id", sa.Uuid(), nullable=False),
        sa.Column("product_id", sa.Uuid(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=True),
        sa.Column("quantity", sa.Float(), nullable=False),
        sa.Column("total_minor", sa.BigInteger(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["product_id"],
            ["expense_products.id"],
            name=op.f("fk_expense_receipt_items_product_id_expense_products"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["receipt_id"],
            ["expense_receipts.id"],
            name=op.f("fk_expense_receipt_items_receipt_id_expense_receipts"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_expense_receipt_items_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_expense_receipt_items")),
        sa.UniqueConstraint(
            "receipt_id", "position", name=op.f("uq_expense_receipt_items_receipt_id_position")
        ),
    )
    with op.batch_alter_table("expense_receipt_items", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_expense_receipt_items_product_id"), ["product_id"], unique=False
        )
        batch_op.create_index(
            "ix_expense_receipt_items_user_id_product_id", ["user_id", "product_id"], unique=False
        )


def downgrade() -> None:
    with op.batch_alter_table("expense_receipt_items", schema=None) as batch_op:
        batch_op.drop_index("ix_expense_receipt_items_user_id_product_id")
        batch_op.drop_index(batch_op.f("ix_expense_receipt_items_product_id"))

    op.drop_table("expense_receipt_items")
    op.drop_table("expense_receipts")
    with op.batch_alter_table("expense_transactions", schema=None) as batch_op:
        batch_op.drop_index("ix_expense_transactions_user_id_review")
        batch_op.drop_index("ix_expense_transactions_user_id_key")
        batch_op.drop_index("ix_expense_transactions_user_id_date")
        batch_op.drop_index("ix_expense_transactions_user_id_answer_id")
        batch_op.drop_index(batch_op.f("ix_expense_transactions_statement_id"))
        batch_op.drop_index(batch_op.f("ix_expense_transactions_product_id"))
        batch_op.drop_index(batch_op.f("ix_expense_transactions_category_id"))

    op.drop_table("expense_transactions")
    with op.batch_alter_table("expense_product_aliases", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_expense_product_aliases_product_id"))

    op.drop_table("expense_product_aliases")
    with op.batch_alter_table("expense_statements", schema=None) as batch_op:
        batch_op.drop_index("ix_expense_statements_user_id_period_last")
        batch_op.drop_index("ix_expense_statements_user_id_created_at")

    op.drop_table("expense_statements")
    with op.batch_alter_table("expense_rules", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_expense_rules_category_id"))

    op.drop_table("expense_rules")
    with op.batch_alter_table("expense_products", schema=None) as batch_op:
        batch_op.drop_index("ix_expense_products_user_id_name")
        batch_op.drop_index(batch_op.f("ix_expense_products_category_id"))

    op.drop_table("expense_products")
    op.drop_table("expense_categories")
    with op.batch_alter_table("expense_banks", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_expense_banks_user_id"))

    op.drop_table("expense_banks")
    op.drop_table("expense_accounts")
    for table, name in SECTION_TABLES:
        rows = sa.table(table, sa.column("section", sa.String))
        op.execute(sa.delete(rows).where(rows.c.section == "expenses"))
        _allow(table, name, OLD)
