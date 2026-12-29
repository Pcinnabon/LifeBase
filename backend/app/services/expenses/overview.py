"""What a month cost: by category, by day and against the months before.

A purchase with a receipt is split by its products: the ones with a category of their own
go there, the rest stays with the category of the purchase. So wine from a supermarket
counts as alcohol, and nothing counts twice.
"""

import calendar
import uuid
from collections import Counter, defaultdict
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    ExpenseKind,
    ExpenseProduct,
    ExpenseReceipt,
    ExpenseReceiptItem,
    ExpenseStatement,
    ExpenseTransaction,
    User,
)

DEFAULT_CURRENCY = "KZT"
MONTHS = 12
SPENDING = (ExpenseKind.EXPENSE, ExpenseKind.REFUND)


def month_of(day: date) -> date:
    return day.replace(day=1)


def add_months(first: date, months: int) -> date:
    index = first.year * 12 + first.month - 1 + months
    return date(index // 12, index % 12 + 1, 1)


def last_months(session: Session, user: User) -> tuple[date | None, date | None]:
    """The last months with a transaction and with a statement."""
    statement, row = ExpenseStatement, ExpenseTransaction
    days = (
        session.scalar(select(func.max(row.date)).where(row.user_id == user.id)),
        session.scalar(select(func.max(statement.period_last)).where(statement.user_id == user.id)),
    )
    first, second = (month_of(day) if day else None for day in days)
    return first, second


def count_transactions(session: Session, user: User, month: date) -> int:
    """Everything in the month, transfers and what is still asked about as well."""
    row = ExpenseTransaction
    return (
        session.scalar(
            select(func.count())
            .select_from(row)
            .where(row.user_id == user.id, row.date >= month, row.date < add_months(month, 1))
        )
        or 0
    )


def main_currency(session: Session, user: User) -> str:
    """The one most of the member's transactions are in."""
    found = session.execute(
        select(ExpenseTransaction.currency, func.count().label("count"))
        .where(ExpenseTransaction.user_id == user.id)
        .group_by(ExpenseTransaction.currency)
        .order_by(func.count().desc(), ExpenseTransaction.currency)
        .limit(1)
    ).first()
    return found.currency if found else DEFAULT_CURRENCY


Splits = dict[uuid.UUID, dict[uuid.UUID | None, int]]


def splits_of(session: Session, user: User, first: date, last: date) -> Splits:
    """By transaction with a receipt: what of its sum belongs to categories of products."""
    rows = session.execute(
        select(
            ExpenseReceipt.transaction_id,
            ExpenseProduct.category_id,
            func.sum(ExpenseReceiptItem.total_minor).label("total"),
        )
        .join(ExpenseReceiptItem, ExpenseReceiptItem.receipt_id == ExpenseReceipt.id)
        .join(ExpenseProduct, ExpenseProduct.id == ExpenseReceiptItem.product_id)
        .join(ExpenseTransaction, ExpenseTransaction.id == ExpenseReceipt.transaction_id)
        .where(
            ExpenseReceipt.user_id == user.id,
            ExpenseTransaction.date >= first,
            ExpenseTransaction.date <= last,
            ExpenseProduct.category_id.is_not(None),
        )
        .group_by(ExpenseReceipt.transaction_id, ExpenseProduct.category_id)
    )
    splits: Splits = defaultdict(dict)
    for transaction_id, category_id, total in rows:
        splits[transaction_id][category_id] = int(total)
    return splits


@dataclass(frozen=True)
class Entry:
    id: uuid.UUID
    date: date
    amount_minor: int
    kind: ExpenseKind
    category_id: uuid.UUID | None
    key: str | None
    name: str


def entries(session: Session, user: User, first: date, last: date, currency: str) -> list[Entry]:
    row = ExpenseTransaction
    return [
        Entry(*found)
        for found in session.execute(
            select(row.id, row.date, row.amount_minor, row.kind, row.category_id, row.key, row.name)
            .where(
                row.user_id == user.id,
                row.date >= first,
                row.date <= last,
                row.currency == currency,
                row.kind != ExpenseKind.TRANSFER,
            )
            .order_by(row.date)
        )
    ]


def by_category(found: Iterable[Entry], splits: Splits) -> dict[uuid.UUID | None, int]:
    """Spending of each category; money back is taken off."""
    totals: dict[uuid.UUID | None, int] = defaultdict(int)
    for entry in found:
        if entry.kind not in SPENDING:
            continue
        rest = -entry.amount_minor
        sign = 1 if rest >= 0 else -1
        for category_id, part in splits.get(entry.id, {}).items():
            # A discount on the whole receipt can make the products cost more than was paid.
            part = min(part, abs(rest)) * sign
            totals[category_id] += part
            rest -= part
        totals[entry.category_id] += rest
    return {category_id: total for category_id, total in totals.items() if total}


def spent(found: Iterable[Entry]) -> int:
    return -sum(entry.amount_minor for entry in found if entry.kind in SPENDING)


def income(found: Iterable[Entry]) -> int:
    return sum(entry.amount_minor for entry in found if entry.kind is ExpenseKind.INCOME)


@dataclass(frozen=True)
class MonthTotal:
    month: date
    spent_minor: int
    income_minor: int


@dataclass(frozen=True)
class Recurring:
    key: str
    name: str
    category_id: uuid.UUID | None
    amount_minor: int
    last_date: date
    next_date: date


@dataclass
class Overview:
    month: date
    last_day: date
    currency: str
    spent_minor: int
    income_minor: int
    # The month before up to the same day, so a month that has just begun compares fairly.
    before_minor: int | None
    categories: dict[uuid.UUID | None, int]
    days: list[int]
    months: list[MonthTotal]
    recurring: list[Recurring]
    # Spending in other currencies: never added to the main one.
    other_currencies: dict[str, int] = field(default_factory=dict)


def overview(session: Session, user: User, month: date, today: date) -> Overview:
    currency = main_currency(session, user)
    length = calendar.monthrange(month.year, month.month)[1]
    end = month.replace(day=length)
    start = add_months(month, 1 - MONTHS)
    found = entries(session, user, start, end, currency)
    this = [entry for entry in found if entry.date >= month]
    current = month == month_of(today)
    last_day = min(end, today) if current else end

    previous = add_months(month, -1)
    before = [entry for entry in found if previous <= entry.date < month]
    if current:
        before = [entry for entry in before if entry.date.day <= last_day.day]
    earlier = any(entry.date < month for entry in found)

    days = [0] * length
    for entry in this:
        if entry.kind in SPENDING:
            days[entry.date.day - 1] -= entry.amount_minor
    grouped: dict[date, list[Entry]] = defaultdict(list)
    for entry in found:
        grouped[month_of(entry.date)].append(entry)
    months = [
        MonthTotal(at, spent(grouped[at]), income(grouped[at]))
        for at in (add_months(start, index) for index in range(MONTHS))
    ]
    # Months before the first record are not "nothing spent".
    while len(months) > 1 and not grouped[months[0].month]:
        months.pop(0)
    return Overview(
        month=month,
        last_day=last_day,
        currency=currency,
        spent_minor=spent(this),
        income_minor=income(this),
        before_minor=spent(before) if earlier else None,
        categories=by_category(this, splits_of(session, user, month, end)),
        days=days,
        months=months,
        recurring=recurring(found, end if not current else today),
        other_currencies=_others(session, user, month, end, currency),
    )


def _others(session: Session, user: User, first: date, last: date, currency: str) -> dict[str, int]:
    row = ExpenseTransaction
    rows = session.execute(
        select(row.currency, func.sum(row.amount_minor))
        .where(
            row.user_id == user.id,
            row.date >= first,
            row.date <= last,
            row.currency != currency,
            row.kind.in_(SPENDING),
        )
        .group_by(row.currency)
        .order_by(row.currency)
    )
    return {code: -int(total) for code, total in rows}


# A monthly payment: at least three in a row, 26 to 35 days apart, about the same sum.
REPEATS = 3
SHORTEST, LONGEST = timedelta(days=26), timedelta(days=35)
SAME_SUM = 0.25


def recurring(found: Sequence[Entry], today: date) -> list[Recurring]:
    """Payments that come every month, the next one first."""
    groups: dict[str, list[Entry]] = defaultdict(list)
    for entry in found:
        if entry.kind is ExpenseKind.EXPENSE and entry.key and entry.date <= today:
            groups[entry.key].append(entry)
    result = []
    for key, group in groups.items():
        last = group[-REPEATS:]
        if len(last) < REPEATS:
            continue
        gaps = [b.date - a.date for a, b in zip(last, last[1:], strict=False)]
        sums = [-entry.amount_minor for entry in last]
        if (
            any(not SHORTEST <= gap <= LONGEST for gap in gaps)
            or max(sums) - min(sums) > SAME_SUM * max(sums)
            or today - last[-1].date > LONGEST
        ):
            continue
        # The usual day of the month, not 30 days ahead.
        day = Counter(entry.date.day for entry in last).most_common(1)[0][0]
        at = add_months(month_of(last[-1].date), 1)
        next_date = at.replace(day=min(day, calendar.monthrange(at.year, at.month)[1]))
        result.append(
            Recurring(
                key=key,
                name=last[-1].name,
                category_id=last[-1].category_id,
                amount_minor=sums[-1],
                last_date=last[-1].date,
                next_date=next_date,
            )
        )
    return sorted(result, key=lambda one: (one.next_date, one.name))
