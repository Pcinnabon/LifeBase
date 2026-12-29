"""The section Storage: what is at home, what to buy and what to cook. Everything belongs
to a household; only the open rows of a receipt belong to the member who added it.

What is left of an item is never stored as a number that everybody overwrites: it is the
sum of a journal (`StockMovement`), so it is always clear where it came from, and a mistake
is taken back by deleting one row. Amounts are whole numbers in the unit of the item:
pieces, grams or millilitres.
"""

import uuid
from datetime import date as Date
from datetime import datetime
from enum import StrEnum

from sqlalchemy import (
    Boolean,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    false,
    true,
)
from sqlalchemy import Date as DateColumn
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base
from app.models.common import Timestamps, UTCDateTime, UUIDPrimaryKey, str_enum

STOCK_NAME_MAX_LENGTH = 100
CATEGORY_NAME_MAX_LENGTH = 50
RECIPE_NAME_MAX_LENGTH = 150
RECIPE_TEXT_MAX_LENGTH = 5000
STOCK_KEY_MAX_LENGTH = 250
ORDER_URL_MAX_LENGTH = 2000
ORDER_NOTE_MAX_LENGTH = 500


class StockUnit(StrEnum):
    PIECE = "pcs"
    GRAM = "g"
    MILLILITRE = "ml"


class StockLevel(StrEnum):
    """For what nobody measures: cereals, spices, oil."""

    ENOUGH = "enough"
    LOW = "low"
    NONE = "none"


class MovementReason(StrEnum):
    RECEIPT = "receipt"
    MANUAL = "manual"
    # Bought by the shopping list, without a receipt.
    SHOPPING = "shopping"
    # Cooked.
    RECIPE = "recipe"
    # Somebody looked and said how much there is.
    INVENTORY = "inventory"
    # Its bar code was scanned at home.
    SCAN = "scan"


class ReceiptRowState(StrEnum):
    # The member is asked what it is.
    OPEN = "open"
    ADDED = "added"
    # Not for the storage, or personal.
    SKIPPED = "skipped"


class StorageCategory(UUIDPrimaryKey, Timestamps, Base):
    """What a thing is: a category of a household."""

    __tablename__ = "storage_categories"
    __table_args__ = (UniqueConstraint("household_id", "code"),)

    household_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("households.id", ondelete="CASCADE"))
    # Of the starting set: clients translate its name. Null for the household's own.
    code: Mapped[str | None] = mapped_column(String(30))
    # The household's name; null while a starting one keeps its own.
    name: Mapped[str | None] = mapped_column(String(CATEGORY_NAME_MAX_LENGTH))
    position: Mapped[int] = mapped_column(Integer)


class StockItem(UUIDPrimaryKey, Timestamps, Base):
    """A thing a household keeps, whatever the shops call it."""

    __tablename__ = "stock_items"
    __table_args__ = (Index("ix_stock_items_household_id_name", "household_id", "name"),)

    household_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("households.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(STOCK_NAME_MAX_LENGTH))
    category_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("storage_categories.id", ondelete="SET NULL"), index=True
    )
    # Null: only a level is kept, not an amount.
    unit: Mapped[StockUnit | None] = mapped_column(str_enum(StockUnit, "stock_unit"))
    # Set only by a member: with so much left it goes to the shopping list. Null: when
    # nothing is left. Zero: the same, and never without `enough`. An item with a level goes
    # there when it is low.
    minimum: Mapped[int | None] = mapped_column(Integer)
    # As much as the household wants to have: the shopping list buys up to it.
    enough: Mapped[int | None] = mapped_column(Integer)
    # The usual package: the shopping list rounds up to it.
    pack: Mapped[int | None] = mapped_column(Integer)
    # How many days it stays good; null for what does not spoil.
    shelf_days: Mapped[int | None] = mapped_column(Integer)
    # It is ordered somewhere, not bought in a shop: it runs out into the orders.
    by_order: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    order_url: Mapped[str | None] = mapped_column(String(ORDER_URL_MAX_LENGTH))
    # The random name of its photo; a part of the address, new with every upload.
    photo_token: Mapped[str | None] = mapped_column(String(64))
    # Whether to ask if there is still some when it was not bought for longer than usual.
    ask: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())
    # The day somebody answered "there is", without saying how much.
    seen_on: Mapped[Date | None] = mapped_column(DateColumn)


class StockMovement(UUIDPrimaryKey, Timestamps, Base):
    __tablename__ = "stock_movements"
    __table_args__ = (
        Index("ix_stock_movements_household_id_created_at", "household_id", "created_at"),
        Index("ix_stock_movements_item_id_created_at", "item_id", "created_at"),
    )

    household_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("households.id", ondelete="CASCADE"))
    item_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("stock_items.id", ondelete="CASCADE"))
    # Exactly one of the two: the unit of the item decides.
    delta: Mapped[int | None] = mapped_column(Integer)
    level: Mapped[StockLevel | None] = mapped_column(str_enum(StockLevel, "stock_level"))
    reason: Mapped[MovementReason] = mapped_column(str_enum(MovementReason, "movement_reason"))
    # What came was in packages of this size: 8 of 450 ml. Null when nobody knows.
    pack: Mapped[int | None] = mapped_column(Integer)
    # The local day it is about.
    date: Mapped[Date] = mapped_column(DateColumn)
    # What came is good until this day.
    expires_on: Mapped[Date | None] = mapped_column(DateColumn)
    member_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), index=True
    )
    # A receipt that is deleted takes back what it has brought. One row, one movement.
    receipt_row_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("storage_receipt_rows.id", ondelete="CASCADE"), unique=True
    )
    # The receipt that came after the food was put away by hand: counted once.
    confirmed_row_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("storage_receipt_rows.id", ondelete="SET NULL"), index=True
    )
    meal_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("meals.id", ondelete="CASCADE"), index=True
    )


class StockAlias(UUIDPrimaryKey, Timestamps, Base):
    """How the shops call an item: a bar code or a printed name. Learned from an answer,
    shared by the household; it holds no shop and no price."""

    __tablename__ = "stock_aliases"
    __table_args__ = (UniqueConstraint("household_id", "key"),)

    household_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("households.id", ondelete="CASCADE"))
    item_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("stock_items.id", ondelete="CASCADE"), index=True
    )
    key: Mapped[str] = mapped_column(String(STOCK_KEY_MAX_LENGTH))
    name: Mapped[str] = mapped_column(String(200))
    # How much of the item one unit of the receipt is: a carton of 900 ml, a kilogram.
    pack: Mapped[int] = mapped_column(Integer)


class StockSkip(UUIDPrimaryKey, Timestamps, Base):
    """What a member never puts into the storage. Personal: the others do not see it."""

    __tablename__ = "stock_skips"
    __table_args__ = (UniqueConstraint("user_id", "key"),)

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    key: Mapped[str] = mapped_column(String(STOCK_KEY_MAX_LENGTH))
    name: Mapped[str] = mapped_column(String(200))


class StorageReceiptRow(UUIDPrimaryKey, Timestamps, Base):
    """A row of a member's receipt on its way to the storage. Only that member sees it."""

    __tablename__ = "storage_receipt_rows"
    __table_args__ = (Index("ix_storage_receipt_rows_user_id_state", "user_id", "state"),)

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    receipt_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("expense_receipts.id", ondelete="CASCADE"), index=True
    )
    receipt_item_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("expense_receipt_items.id", ondelete="CASCADE"), unique=True
    )
    # Negative for a refund.
    quantity: Mapped[float] = mapped_column(Float)
    state: Mapped[ReceiptRowState] = mapped_column(str_enum(ReceiptRowState, "receipt_row_state"))


class StorageOrder(UUIDPrimaryKey, Timestamps, Base):
    """Something the household wants to order, waits for, or has received. It may be about an
    item; one that is not becomes an item when whoever takes it in says so."""

    __tablename__ = "storage_orders"
    __table_args__ = (
        Index("ix_storage_orders_household_id_received_at", "household_id", "received_at"),
    )

    household_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("households.id", ondelete="CASCADE"))
    item_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("stock_items.id", ondelete="SET NULL"), index=True
    )
    name: Mapped[str] = mapped_column(String(STOCK_NAME_MAX_LENGTH))
    # How much, and in what packages. The unit of an item it is about wins over its own.
    amount: Mapped[int | None] = mapped_column(Integer)
    unit: Mapped[StockUnit | None] = mapped_column(str_enum(StockUnit, "stock_unit"))
    pack: Mapped[int | None] = mapped_column(Integer)
    # Where to order it.
    url: Mapped[str | None] = mapped_column(String(ORDER_URL_MAX_LENGTH))
    note: Mapped[str | None] = mapped_column(String(ORDER_NOTE_MAX_LENGTH))
    ordered_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    # It waits somewhere to be picked up.
    arrived_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    received_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    # What it brought into the storage, to take that back with a mistaken "received".
    movement_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("stock_movements.id", ondelete="SET NULL"), index=True
    )


class Recipe(UUIDPrimaryKey, Timestamps, Base):
    __tablename__ = "recipes"
    __table_args__ = (Index("ix_recipes_household_id_name", "household_id", "name"),)

    household_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("households.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(RECIPE_NAME_MAX_LENGTH))
    portions: Mapped[int] = mapped_column(Integer)
    minutes: Mapped[int | None] = mapped_column(Integer)
    text: Mapped[str | None] = mapped_column(String(RECIPE_TEXT_MAX_LENGTH))


class RecipeIngredient(UUIDPrimaryKey, Timestamps, Base):
    __tablename__ = "recipe_ingredients"
    __table_args__ = (UniqueConstraint("recipe_id", "item_id"),)

    recipe_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("recipes.id", ondelete="CASCADE"))
    item_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("stock_items.id", ondelete="CASCADE"), index=True
    )
    # For all the portions, in the unit of the item. Null: to taste, or the item has a level.
    amount: Mapped[int | None] = mapped_column(Integer)
    # The dish works without it: it never goes to the shopping list.
    optional: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    position: Mapped[int] = mapped_column(Integer)


class Meal(UUIDPrimaryKey, Timestamps, Base):
    """A dish on a day of the menu. A task manager can show it as a task and mark it
    cooked."""

    __tablename__ = "meals"
    __table_args__ = (Index("ix_meals_household_id_date", "household_id", "date"),)

    household_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("households.id", ondelete="CASCADE"))
    recipe_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("recipes.id", ondelete="CASCADE"), index=True
    )
    date: Mapped[Date] = mapped_column(DateColumn)
    portions: Mapped[int] = mapped_column(Integer)
    cooked_at: Mapped[datetime | None] = mapped_column(UTCDateTime)


class ShoppingRow(UUIDPrimaryKey, Timestamps, Base):
    """What somebody did to the shopping list. The list itself is counted from the storage
    and the menu; here are rows added by hand and the marks on the counted ones. A mark on
    an item holds until the item moves."""

    __tablename__ = "shopping_rows"
    __table_args__ = (UniqueConstraint("household_id", "item_id"),)

    household_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("households.id", ondelete="CASCADE"))
    item_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("stock_items.id", ondelete="CASCADE"), index=True
    )
    # Something that is not kept in the storage.
    text: Mapped[str | None] = mapped_column(String(STOCK_NAME_MAX_LENGTH))
    # Added by hand: stays until it is bought or removed.
    by_hand: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    # How much to buy, when somebody said so.
    amount: Mapped[int | None] = mapped_column(Integer)
    checked_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    hidden_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
