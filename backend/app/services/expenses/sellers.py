"""How much the member spends at each seller: a shop on statements, on receipts or written
down by hand. People and operations of the bank are not sellers.

One seller can have several keys (its name on a statement, its tax number on a receipt).
They are one when the member calls them the same, so giving a shop the name of another one
joins them.
"""

import hashlib
import uuid
from collections import Counter, defaultdict
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import date
from typing import Any

from sqlalchemy import Row, select
from sqlalchemy.orm import Session

from app.models import (
    ExpenseProduct,
    ExpenseReceipt,
    ExpenseTransaction,
    User,
)
from app.services.expenses.overview import SPENDING, add_months, main_currency, month_of
from app.services.expenses.product_stats import bought

# Prefixes of keys that are not shops (learning.meaning_of).
NOT_SELLERS = ("to:", "from:", "word:")


@dataclass(frozen=True)
class Purchase:
    id: uuid.UUID
    date: date
    amount_minor: int
    currency: str
    category_id: uuid.UUID | None
    key: str | None
    name: str


@dataclass
class Seller:
    id: str
    name: str
    currency: str
    # Refunds too; the newest first.
    purchases: list[Purchase] = field(default_factory=list)

    @property
    def category_id(self) -> uuid.UUID | None:
        return next((one.category_id for one in self.purchases if one.category_id), None)

    @property
    def spent_minor(self) -> int:
        return -sum(one.amount_minor for one in self.purchases)

    @property
    def count(self) -> int:
        return sum(one.amount_minor < 0 for one in self.purchases)

    @property
    def average_minor(self) -> int:
        """Of a purchase; what came back does not make them smaller."""
        paid = -sum(one.amount_minor for one in self.purchases if one.amount_minor < 0)
        return round(paid / self.count) if self.count else 0


def _purchases(session: Session, user: User) -> list[Purchase]:
    row = ExpenseTransaction
    return [
        Purchase(*found)
        for found in session.execute(
            select(
                row.id, row.date, row.amount_minor, row.currency, row.category_id, row.key, row.name
            )
            # Without a name nobody knows where it was.
            .where(row.user_id == user.id, row.kind.in_(SPENDING), row.name != "")
            .order_by(row.date.desc(), row.created_at.desc(), row.id)
        )
        if not (found.key or "").startswith(NOT_SELLERS)
    ]


def all_sellers(session: Session, user: User) -> list[Seller]:
    """Every seller with all its purchases."""
    found = _purchases(session, user)
    # The latest name of a key: a shop without an answer yet has the number of its branch in
    # the name, the key does not.
    names: dict[str, str] = {}
    for one in found:
        if one.key:
            names.setdefault(one.key, one.name)
    sellers: dict[str, Seller] = {}
    for one in found:
        name = names[one.key] if one.key else one.name
        mark = f"{name.casefold()}|{one.currency}"
        seller_id = hashlib.sha256(mark.encode()).hexdigest()[:16]
        seller = sellers.setdefault(seller_id, Seller(seller_id, name, one.currency))
        seller.purchases.append(one)
    return list(sellers.values())


def list_sellers(
    session: Session, user: User, *, first: date | None, search: str | None
) -> list[Seller]:
    """Sellers of a period, the most expensive in all first; other currencies at the end."""
    found = []
    for seller in all_sellers(session, user):
        if search and search.casefold() not in seller.name.casefold():
            continue
        if first:
            seller.purchases = [one for one in seller.purchases if one.date >= first]
        if seller.purchases:
            found.append(seller)
    main = main_currency(session, user)
    return sorted(found, key=lambda one: (one.currency != main, -one.spent_minor, one.id))


def get_seller(session: Session, user: User, seller_id: str) -> Seller | None:
    return next((one for one in all_sellers(session, user) if one.id == seller_id), None)


def seller_id_of(session: Session, user: User, transaction: ExpenseTransaction) -> str | None:
    """The seller of a purchase; null when it is not one."""
    if transaction.kind not in SPENDING or (transaction.key or "").startswith(NOT_SELLERS):
        return None
    for seller in all_sellers(session, user):
        if any(one.id == transaction.id for one in seller.purchases):
            return seller.id
    return None


def months_of(seller: Seller, today: date, most: int = 12) -> list[tuple[date, int]]:
    """Spending of up to a year, month by month, from the first purchase on."""
    totals: dict[date, int] = defaultdict(int)
    for one in seller.purchases:
        totals[month_of(one.date)] -= one.amount_minor
    begun = min(totals)
    months = (add_months(month_of(today), index - most + 1) for index in range(most))
    return [(month, totals[month]) for month in months if month >= begun]


@dataclass(frozen=True)
class SoldProduct:
    id: uuid.UUID
    name: str | None
    spent_minor: int
    quantity: float
    purchases: int


def _receipts_of(session: Session, user: User, seller: Seller) -> Sequence[ExpenseReceipt]:
    ids = {one.id for one in seller.purchases}
    receipts = session.scalars(
        select(ExpenseReceipt)
        .where(ExpenseReceipt.user_id == user.id)
        .order_by(ExpenseReceipt.date.desc())
    )
    return [receipt for receipt in receipts if receipt.transaction_id in ids]


def products_of(
    session: Session, user: User, seller: Seller, *, limit: int
) -> tuple[list[SoldProduct], list[str]]:
    """What was bought there, the most expensive in all first, and the addresses of its
    receipts, the most visited first."""
    receipts = _receipts_of(session, user, seller)
    addresses = Counter(receipt.address for receipt in receipts if receipt.address)
    ids = {one.id for one in seller.purchases}
    totals: dict[uuid.UUID, list[Row[Any]]] = defaultdict(list)
    names: dict[uuid.UUID, str | None] = {}
    row = bought(user)
    for item in session.execute(
        select(row, ExpenseProduct.name.label("name")).join(
            ExpenseProduct, ExpenseProduct.id == row.c.product_id
        )
    ):
        if item.transaction_id in ids:
            totals[item.product_id].append(item)
            names[item.product_id] = item.name
    products = [
        SoldProduct(
            id=product_id,
            name=names[product_id],
            spent_minor=sum(item.total_minor for item in items),
            quantity=round(sum(item.quantity for item in items), 3),
            purchases=len({item.transaction_id for item in items}),
        )
        for product_id, items in totals.items()
    ]
    products.sort(key=lambda one: (-one.spent_minor, one.id))
    return products[:limit], [address for address, _ in addresses.most_common(5)]
