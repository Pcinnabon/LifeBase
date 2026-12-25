"""The member's transactions: the list, one of them, a manual one and corrections."""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models import (
    ExpenseAccount,
    ExpenseKind,
    ExpenseProduct,
    ExpenseReceipt,
    ExpenseReceiptItem,
    ExpenseTransaction,
    User,
)


@dataclass(frozen=True)
class Filters:
    first: date | None = None
    last: date | None = None
    kind: ExpenseKind | None = None
    category_id: uuid.UUID | None = None
    # Spending that has no category yet.
    without_category: bool = False
    key: str | None = None
    search: str | None = None


def _pattern(search: str) -> str:
    escaped = search.lower().replace("\\", r"\\").replace("%", r"\%").replace("_", r"\_")
    return f"%{escaped}%"


def list_transactions(
    session: Session, user: User, filters: Filters, *, limit: int, offset: int
) -> tuple[list[ExpenseTransaction], int]:
    """Newest first. A category also finds the purchases whose products are in it."""
    row = ExpenseTransaction
    where = [row.user_id == user.id]
    if filters.first:
        where.append(row.date >= filters.first)
    if filters.last:
        where.append(row.date <= filters.last)
    if filters.kind:
        where.append(row.kind == filters.kind)
    if filters.key:
        where.append(row.key == filters.key)
    if filters.category_id:
        with_products = (
            select(ExpenseReceipt.transaction_id)
            .join(ExpenseReceiptItem, ExpenseReceiptItem.receipt_id == ExpenseReceipt.id)
            .join(ExpenseProduct, ExpenseProduct.id == ExpenseReceiptItem.product_id)
            .where(
                ExpenseReceipt.user_id == user.id,
                ExpenseProduct.category_id == filters.category_id,
            )
        )
        where.append(or_(row.category_id == filters.category_id, row.id.in_(with_products)))
    if filters.without_category:
        where.append(row.category_id.is_(None))
        where.append(row.kind.in_([ExpenseKind.EXPENSE, ExpenseKind.REFUND]))
    if filters.search:
        pattern = _pattern(filters.search)
        bought = (
            select(ExpenseReceipt.transaction_id)
            .join(ExpenseReceiptItem, ExpenseReceiptItem.receipt_id == ExpenseReceipt.id)
            .join(ExpenseProduct, ExpenseProduct.id == ExpenseReceiptItem.product_id)
            .where(
                ExpenseReceipt.user_id == user.id,
                func.lower(ExpenseProduct.name).like(pattern, escape="\\"),
            )
        )
        where.append(
            or_(
                func.lower(row.name).like(pattern, escape="\\"),
                func.lower(row.details).like(pattern, escape="\\"),
                func.lower(row.note).like(pattern, escape="\\"),
                row.product_id.in_(
                    select(ExpenseProduct.id).where(
                        ExpenseProduct.user_id == user.id,
                        func.lower(ExpenseProduct.name).like(pattern, escape="\\"),
                    )
                ),
                row.id.in_(bought),
            )
        )
    total = session.scalar(select(func.count()).select_from(row).where(*where)) or 0
    rows = session.scalars(
        select(row)
        .where(*where)
        .order_by(row.date.desc(), row.created_at.desc(), row.id)
        .limit(limit)
        .offset(offset)
    ).all()
    return list(rows), total


def items_counts(session: Session, user: User, ids: Sequence[uuid.UUID]) -> dict[uuid.UUID, int]:
    if not ids:
        return {}
    rows = session.execute(
        select(ExpenseReceipt.transaction_id, func.count())
        .join(ExpenseReceiptItem, ExpenseReceiptItem.receipt_id == ExpenseReceipt.id)
        .where(ExpenseReceipt.user_id == user.id, ExpenseReceipt.transaction_id.in_(ids))
        .group_by(ExpenseReceipt.transaction_id)
    )
    return {transaction_id: count for transaction_id, count in rows}


def found_products(
    session: Session, user: User, rows: Sequence[ExpenseTransaction], search: str
) -> dict[uuid.UUID, str]:
    """The product a search has found a transaction by, when its own words do not say why it
    is there."""
    words = search.lower()
    silent = [
        row.id
        for row in rows
        if not any(words in (text or "").lower() for text in (row.name, row.details, row.note))
    ]
    if not silent:
        return {}
    found = session.execute(
        select(ExpenseReceipt.transaction_id, func.min(ExpenseProduct.name))
        .join(ExpenseReceiptItem, ExpenseReceiptItem.receipt_id == ExpenseReceipt.id)
        .join(ExpenseProduct, ExpenseProduct.id == ExpenseReceiptItem.product_id)
        .where(
            ExpenseReceipt.user_id == user.id,
            ExpenseReceipt.transaction_id.in_(silent),
            func.lower(ExpenseProduct.name).like(_pattern(search), escape="\\"),
        )
        .group_by(ExpenseReceipt.transaction_id)
    )
    return {transaction_id: name for transaction_id, name in found if name}


def item_names(
    session: Session, user: User, rows: Sequence[ExpenseTransaction]
) -> dict[uuid.UUID, str | None]:
    """What manual ones were for, by the product."""
    ids = {row.product_id for row in rows if row.product_id}
    if not ids:
        return {}
    found = session.execute(
        select(ExpenseProduct.id, ExpenseProduct.name).where(
            ExpenseProduct.user_id == user.id, ExpenseProduct.id.in_(ids)
        )
    )
    return {product_id: name for product_id, name in found}


def get_transaction(
    session: Session, user: User, transaction_id: uuid.UUID
) -> ExpenseTransaction | None:
    return session.scalars(
        select(ExpenseTransaction).where(
            ExpenseTransaction.user_id == user.id, ExpenseTransaction.id == transaction_id
        )
    ).one_or_none()


def receipt_of(session: Session, user: User, transaction_id: uuid.UUID) -> ExpenseReceipt | None:
    return session.scalars(
        select(ExpenseReceipt).where(
            ExpenseReceipt.user_id == user.id, ExpenseReceipt.transaction_id == transaction_id
        )
    ).one_or_none()


def items_of(
    session: Session, user: User, receipt: ExpenseReceipt
) -> list[tuple[ExpenseReceiptItem, ExpenseProduct]]:
    rows = session.execute(
        select(ExpenseReceiptItem, ExpenseProduct)
        .join(ExpenseProduct, ExpenseProduct.id == ExpenseReceiptItem.product_id)
        .where(ExpenseReceiptItem.user_id == user.id, ExpenseReceiptItem.receipt_id == receipt.id)
        .order_by(ExpenseReceiptItem.position)
    ).all()
    return [(item, product) for item, product in rows]


def account_of(
    session: Session, user: User, transaction: ExpenseTransaction
) -> ExpenseAccount | None:
    if transaction.account_id is None:
        return None
    return session.scalars(
        select(ExpenseAccount).where(
            ExpenseAccount.user_id == user.id, ExpenseAccount.id == transaction.account_id
        )
    ).one_or_none()


def signed(kind: ExpenseKind, amount_minor: int) -> int:
    """A sum the member typed, without a sign: which way the money went follows the kind."""
    return amount_minor if kind in {ExpenseKind.INCOME, ExpenseKind.REFUND} else -amount_minor
