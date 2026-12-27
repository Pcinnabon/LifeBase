"""The section Expenses: what a member earns and spends. Everything here is personal and
belongs to the account that uploaded it.

Money is kept in minor units (tiyn, cents) as whole numbers, always with its currency.
Money that left an account is negative, money that came is positive.
"""

import uuid
from datetime import date, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    Date,
    Float,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    String,
    UniqueConstraint,
    false,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base
from app.models.common import Timestamps, UTCDateTime, UUIDPrimaryKey, str_enum, utc_now

EXPENSE_NAME_MAX_LENGTH = 200
EXPENSE_NOTE_MAX_LENGTH = 500
DETAILS_MAX_LENGTH = 1000
KEY_MAX_LENGTH = 250


class ExpenseKind(StrEnum):
    EXPENSE = "expense"
    INCOME = "income"
    # Between the member's own accounts, a deposit, cash from an ATM: nothing is spent.
    TRANSFER = "transfer"
    # Money back for a purchase: it reduces the spending of its category.
    REFUND = "refund"


class ExpenseSource(StrEnum):
    STATEMENT = "statement"
    RECEIPT = "receipt"
    MANUAL = "manual"


class ExpenseReview(StrEnum):
    """What the member has to say about a transaction before it is settled. The answer is
    kept as a rule, so the same thing is asked only once."""

    # A new shop: which category?
    MERCHANT = "merchant"
    # Money sent to somebody new: is it spending?
    PERSON = "person"
    # Money that came from somebody new: is it income?
    SENDER = "sender"
    # Cash from an ATM: is it spent at once, or are the purchases written down?
    CASH = "cash"
    # The parser does not know this operation of the bank.
    OPERATION = "operation"


class ExpenseBank(UUIDPrimaryKey, Timestamps, Base):
    """A bank a member has added: how its statements are laid out."""

    __tablename__ = "expense_banks"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(60))
    # schemas/bank_template.py: names of columns and words, nothing to run.
    template: Mapped[dict[str, Any]] = mapped_column(JSON)


class ExpenseAccount(UUIDPrimaryKey, Timestamps, Base):
    """A card a statement was made for: the bank and the last four digits only."""

    __tablename__ = "expense_accounts"
    __table_args__ = (UniqueConstraint("user_id", "bank", "last_digits"),)

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    # A code of a statement format (services/expenses/statements.py), or of the member's own
    # bank (services/expenses/banks.py).
    bank: Mapped[str] = mapped_column(String(30))
    # Empty when a bank's template does not say where they stand.
    last_digits: Mapped[str] = mapped_column(String(4))
    name: Mapped[str] = mapped_column(String(EXPENSE_NAME_MAX_LENGTH))


class ExpenseStatement(UUIDPrimaryKey, Timestamps, Base):
    """An uploaded statement: what came of it. The file itself is not kept."""

    __tablename__ = "expense_statements"
    __table_args__ = (
        Index("ix_expense_statements_user_id_created_at", "user_id", "created_at"),
        Index("ix_expense_statements_user_id_period_last", "user_id", "period_last"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    account_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("expense_accounts.id", ondelete="CASCADE")
    )
    period_first: Mapped[date | None] = mapped_column(Date)
    period_last: Mapped[date | None] = mapped_column(Date)
    added: Mapped[int] = mapped_column(Integer)
    # Rows that were here already, from an overlapping statement.
    repeated: Mapped[int] = mapped_column(Integer)
    # Rows that could not be read when the member chose to add it as it was.
    unread: Mapped[int] = mapped_column(Integer)
    # How far the rows are from the bank's own total: zero when they agree, above zero when
    # so much is missing. Null when the statement has no totals.
    gap_minor: Mapped[int | None] = mapped_column(BigInteger)
    currency: Mapped[str] = mapped_column(String(3))


class ExpenseCategory(UUIDPrimaryKey, Timestamps, Base):
    __tablename__ = "expense_categories"
    __table_args__ = (UniqueConstraint("user_id", "code"),)

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    # Of the starting set: clients translate its name. Null for the member's own.
    code: Mapped[str | None] = mapped_column(String(30))
    # The member's name; null while a starting category keeps its own.
    name: Mapped[str | None] = mapped_column(String(50))
    # A code of the picture; clients draw it.
    icon: Mapped[str] = mapped_column(String(30))
    position: Mapped[int] = mapped_column(Integer)
    # The most the member wants to spend here in a month, in the currency of their totals.
    limit_minor: Mapped[int | None] = mapped_column(BigInteger)


class ExpenseTransaction(UUIDPrimaryKey, Timestamps, Base):
    __tablename__ = "expense_transactions"
    __table_args__ = (
        # The same row of overlapping statements is one transaction. Null for manual ones.
        UniqueConstraint("user_id", "fingerprint"),
        Index("ix_expense_transactions_user_id_date", "user_id", "date"),
        Index("ix_expense_transactions_user_id_key", "user_id", "key"),
        Index("ix_expense_transactions_user_id_review", "user_id", "review"),
        Index("ix_expense_transactions_user_id_answer_id", "user_id", "answer_id"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    account_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("expense_accounts.id", ondelete="CASCADE")
    )
    statement_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("expense_statements.id", ondelete="CASCADE"), index=True
    )
    category_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("expense_categories.id", ondelete="SET NULL"), index=True
    )
    # What a manual one was spent on or came for, one product of the member's.
    product_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("expense_products.id", ondelete="SET NULL"), index=True
    )
    date: Mapped[date] = mapped_column(Date)
    amount_minor: Mapped[int] = mapped_column(BigInteger)
    currency: Mapped[str] = mapped_column(String(3))
    kind: Mapped[ExpenseKind] = mapped_column(str_enum(ExpenseKind, "expense_kind"))
    source: Mapped[ExpenseSource] = mapped_column(str_enum(ExpenseSource, "expense_source"))
    review: Mapped[ExpenseReview | None] = mapped_column(str_enum(ExpenseReview, "expense_review"))
    # What the member reads: a shop, a person. Empty in a manual one with a product and
    # no place.
    name: Mapped[str] = mapped_column(String(EXPENSE_NAME_MAX_LENGTH))
    # What a rule recognizes the shop, person or operation by. Null for manual ones.
    key: Mapped[str | None] = mapped_column(String(KEY_MAX_LENGTH))
    # The words of the statement.
    details: Mapped[str | None] = mapped_column(String(DETAILS_MAX_LENGTH))
    note: Mapped[str | None] = mapped_column(String(EXPENSE_NOTE_MAX_LENGTH))
    # The bank has not confirmed it yet: a later statement brings the final row.
    pending: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    cash: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    fingerprint: Mapped[str | None] = mapped_column(String(64))
    # The answer that settled it last, so the answer can be taken back. Not a key of a table.
    answer_id: Mapped[uuid.UUID | None] = mapped_column()


class ExpenseRule(UUIDPrimaryKey, Timestamps, Base):
    """What the section has learned from a member's answer."""

    __tablename__ = "expense_rules"
    __table_args__ = (UniqueConstraint("user_id", "key"),)

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    key: Mapped[str] = mapped_column(String(KEY_MAX_LENGTH))
    # What was asked about.
    about: Mapped[ExpenseReview] = mapped_column(str_enum(ExpenseReview, "expense_rule_about"))
    name: Mapped[str] = mapped_column(String(EXPENSE_NAME_MAX_LENGTH))
    kind: Mapped[ExpenseKind] = mapped_column(str_enum(ExpenseKind, "expense_rule_kind"))
    category_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("expense_categories.id", ondelete="SET NULL"), index=True
    )
    # When the member gave this answer or changed it.
    answered_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utc_now)
    # The answer that made it: taken back, it takes the rule with it.
    answer_id: Mapped[uuid.UUID | None] = mapped_column()


class ExpenseReceipt(UUIDPrimaryKey, Timestamps, Base):
    """A fiscal receipt. It never adds spending of its own: it tells what a transaction
    was spent on."""

    __tablename__ = "expense_receipts"
    __table_args__ = (UniqueConstraint("user_id", "register_number", "fiscal_sign"),)

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    transaction_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("expense_transactions.id", ondelete="CASCADE"), unique=True
    )
    # The cash register and the receipt's number there, from the QR code. Null for a
    # receipt an assistant has read.
    register_number: Mapped[str | None] = mapped_column(String(20))
    fiscal_sign: Mapped[str | None] = mapped_column(String(20))
    seller: Mapped[str] = mapped_column(String(EXPENSE_NAME_MAX_LENGTH))
    seller_bin: Mapped[str | None] = mapped_column(String(12))
    address: Mapped[str | None] = mapped_column(String(300))
    # The local date and time printed on it.
    date: Mapped[date] = mapped_column(Date)
    time: Mapped[str | None] = mapped_column(String(5))
    total_minor: Mapped[int] = mapped_column(BigInteger)
    currency: Mapped[str] = mapped_column(String(3))


class ExpenseProduct(UUIDPrimaryKey, Timestamps, Base):
    """A product of the member's receipts and manual entries, whatever each shop calls it."""

    __tablename__ = "expense_products"
    __table_args__ = (Index("ix_expense_products_user_id_name", "user_id", "name"),)

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    # Null when the receipt has only a code: the member is asked for the name.
    name: Mapped[str | None] = mapped_column(String(EXPENSE_NAME_MAX_LENGTH))
    # Null: the category of the purchase.
    category_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("expense_categories.id", ondelete="SET NULL"), index=True
    )


class ExpenseProductAlias(UUIDPrimaryKey, Timestamps, Base):
    """What a product is recognized by: a bar code, a catalogue code, a name on receipts."""

    __tablename__ = "expense_product_aliases"
    __table_args__ = (UniqueConstraint("user_id", "key"),)

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    product_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("expense_products.id", ondelete="CASCADE"), index=True
    )
    key: Mapped[str] = mapped_column(String(KEY_MAX_LENGTH))


class ExpenseReceiptItem(UUIDPrimaryKey, Timestamps, Base):
    __tablename__ = "expense_receipt_items"
    __table_args__ = (
        UniqueConstraint("receipt_id", "position"),
        Index("ix_expense_receipt_items_user_id_product_id", "user_id", "product_id"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    receipt_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("expense_receipts.id", ondelete="CASCADE")
    )
    product_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("expense_products.id", ondelete="CASCADE"), index=True
    )
    position: Mapped[int] = mapped_column(Integer)
    # The name as printed; null when the receipt has none.
    name: Mapped[str | None] = mapped_column(String(EXPENSE_NAME_MAX_LENGTH))
    quantity: Mapped[float] = mapped_column(Float)
    # What was paid for the row, with its discount.
    total_minor: Mapped[int] = mapped_column(BigInteger)


class ExpenseWaitingStatement(UUIDPrimaryKey, Timestamps, Base):
    """The file of a statement a member has handed to an assistant to finish. The only place
    where a file of theirs is kept: until it is added or `expires_at`, whichever is first."""

    __tablename__ = "expense_waiting_statements"
    __table_args__ = (
        Index("ix_expense_waiting_statements_user_id_expires_at", "user_id", "expires_at"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    # Of the file, as the member called it.
    name: Mapped[str] = mapped_column(String(EXPENSE_NAME_MAX_LENGTH))
    # An id of `GET /expenses/banks`; null when nobody has said it yet.
    bank: Mapped[str | None] = mapped_column(String(40))
    data: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime, index=True)
