"""How much of each product was bought, for how much and where."""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date
from typing import Any

from sqlalchemy import Row, Subquery, func, literal, null, select, union_all
from sqlalchemy.orm import Session

from app.models import (
    ExpenseKind,
    ExpenseProduct,
    ExpenseReceipt,
    ExpenseReceiptItem,
    ExpenseTransaction,
    User,
)


def bought(user: User) -> Subquery:
    """Everything the member has bought by product: the rows of receipts, and manual
    entries that say what they were for. A receipt knows better than the entry it joined, but
    the shop has the name the member knows it by, not the printed one."""
    item, receipt, row = ExpenseReceiptItem, ExpenseReceipt, ExpenseTransaction
    with_receipt = select(receipt.transaction_id).where(receipt.user_id == user.id)
    return union_all(
        select(
            item.product_id,
            receipt.transaction_id,
            receipt.date,
            receipt.time,
            row.name.label("seller"),
            row.category_id,
            item.name.label("printed_name"),
            item.quantity,
            item.total_minor,
            receipt.currency,
            literal(0).label("manual"),
        )
        .join(receipt, receipt.id == item.receipt_id)
        .join(row, row.id == receipt.transaction_id)
        .where(item.user_id == user.id, row.user_id == user.id),
        select(
            row.product_id,
            row.id,
            row.date,
            null(),
            row.name,
            row.category_id,
            null(),
            literal(1.0),
            -row.amount_minor,
            row.currency,
            literal(1),
        ).where(
            row.user_id == user.id,
            row.product_id.is_not(None),
            row.kind == ExpenseKind.EXPENSE,
            row.id.not_in(with_receipt),
        ),
    ).subquery()


@dataclass(frozen=True)
class ProductTotal:
    id: uuid.UUID
    name: str | None
    category_id: uuid.UUID | None
    purchase_category_id: uuid.UUID | None
    spent_minor: int
    quantity: float
    purchases: int
    last_date: date
    first_date: date
    currency: str
    last_seller: str
    last_price_minor: int


def list_products(
    session: Session,
    user: User,
    *,
    first: date | None,
    search: str | None,
    category_id: uuid.UUID | None,
    product_id: uuid.UUID | None = None,
    limit: int,
    offset: int,
) -> tuple[list[ProductTotal], int]:
    """Products bought in the period, the most expensive in all first."""
    row = bought(user)
    where = [ExpenseProduct.user_id == user.id]
    if first:
        where.append(row.c.date >= first)
    if category_id:
        where.append(ExpenseProduct.category_id == category_id)
    if product_id:
        where.append(ExpenseProduct.id == product_id)
    if search:
        escaped = search.lower().replace("\\", r"\\").replace("%", r"\%").replace("_", r"\_")
        where.append(func.lower(ExpenseProduct.name).like(f"%{escaped}%", escape="\\"))
    spent = func.sum(row.c.total_minor)
    query = (
        select(
            ExpenseProduct.id,
            ExpenseProduct.name,
            ExpenseProduct.category_id,
            spent.label("spent"),
            func.sum(row.c.quantity),
            func.count(func.distinct(row.c.transaction_id)),
            func.max(row.c.date),
            func.min(row.c.date),
            row.c.currency,
        )
        .join(row, row.c.product_id == ExpenseProduct.id)
        .where(*where)
        .group_by(
            ExpenseProduct.id,
            ExpenseProduct.name,
            ExpenseProduct.category_id,
            row.c.currency,
        )
    )
    total = session.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = session.execute(
        query.order_by(spent.desc(), ExpenseProduct.id).limit(limit).offset(offset)
    ).all()
    last = _last_purchases(session, user, [found[0] for found in rows])
    return [
        ProductTotal(
            id=found[0],
            name=found[1],
            category_id=found[2],
            purchase_category_id=last[found[0]].category_id,
            spent_minor=int(found[3]),
            quantity=round(float(found[4]), 3),
            purchases=found[5],
            last_date=found[6],
            first_date=found[7],
            currency=found[8],
            last_seller=last[found[0]].seller,
            last_price_minor=round(last[found[0]].total_minor / last[found[0]].quantity),
        )
        for found in rows
    ], total


def _last_purchases(
    session: Session, user: User, ids: Sequence[uuid.UUID]
) -> dict[uuid.UUID, Row[Any]]:
    """Of each product: where it was bought the last time, and for how much."""
    row = bought(user)
    order = (row.c.date.desc(), row.c.time.desc(), row.c.transaction_id)
    ranked = (
        select(
            row, func.row_number().over(partition_by=row.c.product_id, order_by=order).label("rank")
        )
        .where(row.c.product_id.in_(ids))
        .subquery()
    )
    found = session.execute(select(ranked).where(ranked.c.rank == 1))
    return {one.product_id: one for one in found}


def purchases_of(
    session: Session, user: User, product_id: uuid.UUID, *, limit: int
) -> Sequence[Row[Any]]:
    """The latest first."""
    row = bought(user)
    return session.execute(
        select(row)
        .where(row.c.product_id == product_id)
        .order_by(row.c.date.desc(), row.c.time.desc(), row.c.transaction_id)
        .limit(limit)
    ).all()
