"""orders of a household

What to order, what is on its way and what has come. An item says whether it is ordered.

Revision ID: a4d70c19be52
Revises: 5e2b8d41c7a3
Create Date: 2026-12-28 23:45:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "a4d70c19be52"
down_revision: str | Sequence[str] | None = "5e2b8d41c7a3"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("stock_items") as batch_op:
        batch_op.add_column(
            sa.Column("by_order", sa.Boolean(), server_default=sa.text("0"), nullable=False)
        )
        batch_op.add_column(sa.Column("order_url", sa.String(length=2000), nullable=True))
    op.create_table(
        "storage_orders",
        sa.Column("household_id", sa.Uuid(), nullable=False),
        sa.Column("item_id", sa.Uuid(), nullable=True),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("amount", sa.Integer(), nullable=True),
        sa.Column(
            "unit",
            sa.Enum("pcs", "g", "ml", name="stock_unit", native_enum=False, create_constraint=True),
            nullable=True,
        ),
        sa.Column("pack", sa.Integer(), nullable=True),
        sa.Column("url", sa.String(length=2000), nullable=True),
        sa.Column("note", sa.String(length=500), nullable=True),
        sa.Column("ordered_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("arrived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("received_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("movement_id", sa.Uuid(), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["household_id"],
            ["households.id"],
            name=op.f("fk_storage_orders_household_id_households"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["item_id"],
            ["stock_items.id"],
            name=op.f("fk_storage_orders_item_id_stock_items"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["movement_id"],
            ["stock_movements.id"],
            name=op.f("fk_storage_orders_movement_id_stock_movements"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_storage_orders")),
    )
    op.create_index(
        "ix_storage_orders_household_id_received_at",
        "storage_orders",
        ["household_id", "received_at"],
        unique=False,
    )
    op.create_index(op.f("ix_storage_orders_item_id"), "storage_orders", ["item_id"], unique=False)
    op.create_index(
        op.f("ix_storage_orders_movement_id"), "storage_orders", ["movement_id"], unique=False
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_storage_orders_movement_id"), table_name="storage_orders")
    op.drop_index(op.f("ix_storage_orders_item_id"), table_name="storage_orders")
    op.drop_index("ix_storage_orders_household_id_received_at", table_name="storage_orders")
    op.drop_table("storage_orders")
    with op.batch_alter_table("stock_items") as batch_op:
        batch_op.drop_column("order_url")
        batch_op.drop_column("by_order")
