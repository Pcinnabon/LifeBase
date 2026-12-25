"""What to offer while a member types where a purchase was or what for: everything they have
already written or uploaded. A new name needs no list of its own: it is offered as soon as a
transaction has it, and goes with the last one."""

import uuid
from collections import Counter
from dataclasses import dataclass

from sqlalchemy import Select, literal, select
from sqlalchemy.orm import Session

from app.models import ExpenseKind, ExpenseProduct, ExpenseTransaction, User
from app.services.expenses.formats import squeeze
from app.services.expenses.product_stats import bought
from app.services.expenses.sellers import all_sellers

MOST = 500


@dataclass(frozen=True)
class Suggestion:
    name: str
    category_id: uuid.UUID | None = None


def _senders(session: Session, user: User) -> list[Suggestion]:
    row = ExpenseTransaction
    names = list(
        session.scalars(
            select(row.name)
            .where(row.user_id == user.id, row.kind == ExpenseKind.INCOME, row.name != "")
            .order_by(row.date.desc(), row.created_at.desc())
        )
    )
    # The latest spelling; the most frequent first.
    latest: dict[str, str] = {}
    for name in names:
        latest.setdefault(name.casefold(), name)
    counts = Counter(name.casefold() for name in names)
    return [Suggestion(latest[key]) for key, _ in counts.most_common()]


def places(session: Session, user: User, kind: ExpenseKind) -> list[Suggestion]:
    """Shops, the most visited first; for income, who sent it."""
    if kind is ExpenseKind.INCOME:
        return _senders(session, user)
    # A shop with purchases in two currencies is two sellers and one place.
    found: dict[str, Suggestion] = {}
    for seller in sorted(all_sellers(session, user), key=lambda one: -one.count):
        found.setdefault(seller.name.casefold(), Suggestion(seller.name, seller.category_id))
    return list(found.values())


def items(session: Session, user: User, kind: ExpenseKind) -> list[Suggestion]:
    """What the member has written themselves, then the products of receipts."""
    product = ExpenseProduct
    query: Select[str | None, uuid.UUID | None, int]
    if kind is ExpenseKind.INCOME:
        row = ExpenseTransaction
        query = (
            select(product.name, product.category_id, literal(1))
            .join(row, row.product_id == product.id)
            .where(row.user_id == user.id, row.kind == ExpenseKind.INCOME)
        )
    else:
        found = bought(user)
        query = select(product.name, product.category_id, found.c.manual).join(
            found, found.c.product_id == product.id
        )
    times: Counter[Suggestion] = Counter()
    own: Counter[Suggestion] = Counter()
    for name, category_id, manual in session.execute(query):
        if name:
            one = Suggestion(name, None if kind is ExpenseKind.INCOME else category_id)
            times[one] += 1
            own[one] += manual
    return sorted(times, key=lambda one: (-own[one], -times[one], one.name))


def known_place(session: Session, user: User, kind: ExpenseKind, name: str) -> str:
    """The name of a place as it is spelled already, or a new one."""
    typed = squeeze(name)
    known = {one.name.casefold(): one.name for one in places(session, user, kind)}
    return known.get(typed.casefold(), typed)
