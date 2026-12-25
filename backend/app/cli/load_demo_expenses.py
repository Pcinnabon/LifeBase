"""Fill the section Expenses of a local account with made-up months of spending.

Run from the repository root (see scripts/load_demo_expenses.py):
    python scripts/load_demo_expenses.py you@example.test
The rows go the way of a real statement: the same import, the same answers, receipts.
A few questions stay open, to see how the section asks. Refuses to run with
APP_ENV=production and in an account that already has transactions.
"""

import argparse
import json
import random
import sys
from calendar import monthrange
from collections.abc import Callable, Sequence
from datetime import date, timedelta
from itertools import cycle, groupby
from pathlib import Path
from typing import Any

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import REPO_ROOT, Settings, get_settings
from app.core.db import get_session_factory
from app.models import (
    ExpenseKind,
    ExpenseReceipt,
    ExpenseStatement,
    ExpenseTransaction,
    User,
    UserSection,
)
from app.models.common import utc_now
from app.models.user import normalize_email
from app.services.expenses.categories import ensure_categories
from app.services.expenses.formats import load_format
from app.services.expenses.importing import import_statement
from app.services.expenses.learning import answer
from app.services.expenses.ofd import ParsedItem, ParsedReceipt, ReceiptLink
from app.services.expenses.products import codes_of
from app.services.expenses.receipts import add_receipt
from app.services.expenses.statements import Operation, ParsedStatement, StatementRow
from app.services.users import get_user_by_email

SEED_FILE = REPO_ROOT / "seed" / "expenses" / "demo.json"
BANK = "freedom"


def _rows(data: dict[str, Any], today: date) -> list[StatementRow]:
    words = load_format(BANK)["operations"]
    # The same numbers every time: a screenshot can be repeated.
    chance = random.Random(1)  # noqa: S311

    def row(day: date, amount: int, word: str, details: str) -> StatementRow:
        operation = Operation(words.get(word, "unknown"))
        return StatementRow(day, amount, "KZT", word, operation, details)

    purchase = next(word for word, code in words.items() if code == Operation.PURCHASE)
    rows = [row(today - timedelta(days=ago), *rest) for ago, *rest in data["recent"]]
    first = today.replace(day=1)
    for _ in range(data["months"] - 1):
        first = (first - timedelta(days=1)).replace(day=1)
    day = first
    while day <= today:
        rows += [row(day, *rest) for on, *rest in data["monthly"] if on == day.day]
        for index, (every, low, high, details) in enumerate(data["often"]):
            if (day.toordinal() + index * 2) % every == 0:
                amount = chance.randrange(low, high, 1000)
                rows.append(row(day, -amount, purchase, details))
        day += timedelta(days=1)
    return sorted(rows, key=lambda one: one.date, reverse=True)


def _items(spec: dict[str, Any], total: int, chance: random.Random) -> list[ParsedItem]:
    items: list[ParsedItem] = []
    left = total
    goods = chance.sample(spec["goods"], 5)
    if chance.random() < 0.15:
        goods.insert(0, spec["rare"])
    for name, price, gtin in goods:
        if price <= left:
            items.append(ParsedItem(name, 1, price, gtin=gtin))
            left -= price
    # A bigger purchase has more of the same.
    for item in cycle(list(items)):
        price = round(item.total_minor / item.quantity)
        if min(one.total_minor / one.quantity for one in items) > left:
            break
        if price <= left:
            item.quantity += 1
            item.total_minor += price
            left -= price
    if left:
        name, price, gtin = spec["goods"][2]
        items.append(ParsedItem(name, round(left / price, 3), left, gtin=gtin))
    return items


def _receipts(session: Session, user: User, spec: dict[str, Any]) -> int:
    chance = random.Random(2)  # noqa: S311
    purchases = session.scalars(
        select(ExpenseTransaction)
        .where(
            ExpenseTransaction.user_id == user.id,
            ExpenseTransaction.details.contains(spec["shop"]),
        )
        .order_by(ExpenseTransaction.date.desc())
    ).all()
    for number, purchase in enumerate(purchases):
        total = -purchase.amount_minor
        items = _items(spec, total, chance)
        if number == 0:
            # The shop printed only the code of this one: the member is asked.
            items[0].name, items[0].gtin = None, spec["unnamed"]
        parsed = ParsedReceipt(
            seller=spec["seller"],
            seller_bin=spec["bin"],
            address=spec["address"],
            date=purchase.date,
            time=f"{9 + number % 12:02d}:{number * 7 % 60:02d}",
            total_minor=total,
            refund=False,
            cash=False,
            items=items,
        )
        link = ReceiptLink("010100000001", f"{900000000000 + number}", purchase.date)
        add_receipt(session, user, link, parsed)
    return len(purchases)


def fill(session: Session, user: User, data: dict[str, Any], today: date) -> tuple[int, int]:
    """Returns how many transactions and receipts were added."""
    added = 0
    # A statement a month, like a member orders them.
    rows = sorted(_rows(data, today), key=lambda row: row.date)
    for first, listed in groupby(rows, key=lambda row: row.date.replace(day=1)):
        end = first.replace(day=monthrange(first.year, first.month)[1])
        parsed = ParsedStatement(
            BANK, data["title"], data["last_digits"], first, min(end, today), rows=list(listed)
        )
        parsed.gap_minor = 0
        added += import_statement(session, user, parsed).added
    categories = ensure_categories(session, user)
    for category in categories:
        category.limit_minor = data["limits"].get(category.code)
    codes = codes_of(categories)
    for key, (code, name) in data["answers"].items():
        answer(
            session,
            user,
            key=key,
            kind=ExpenseKind.EXPENSE,
            category_id=codes[code],
            name=name,
            remember=True,
        )
    for key, name in data["income"].items():
        answer(
            session,
            user,
            key=key,
            kind=ExpenseKind.INCOME,
            category_id=None,
            name=name,
            remember=True,
        )
    receipts = _receipts(session, user, data["receipts"])
    # As if brought long ago: Today reminds of new ones.
    long_ago = utc_now() - timedelta(days=data["brought_days_ago"])
    for model in (ExpenseReceipt, ExpenseStatement, UserSection):
        session.execute(update(model).where(model.user_id == user.id).values(created_at=long_ago))
    return added, receipts


def main(
    argv: Sequence[str] | None = None,
    session_factory: Callable[[], Session] | None = None,
    settings: Settings | None = None,
    seed_file: Path = SEED_FILE,
) -> int:
    parser = argparse.ArgumentParser(
        prog="load_demo_expenses", description="Made-up months of spending (local only)."
    )
    parser.add_argument("email", help="your own local account")
    args = parser.parse_args(argv)
    if (settings or get_settings()).app_env == "production":
        print("Error: demo data is never loaded with APP_ENV=production.", file=sys.stderr)
        return 1
    data = json.loads(seed_file.read_text(encoding="utf-8"))
    make_session = session_factory or get_session_factory()
    with make_session() as session:
        user = get_user_by_email(session, normalize_email(args.email))
        if user is None:
            print("Error: no local user with this email; sign in first.", file=sys.stderr)
            return 1
        mine = select(ExpenseTransaction.id).where(ExpenseTransaction.user_id == user.id)
        if session.scalar(mine.limit(1)) is not None:
            print("Error: this account already has transactions.", file=sys.stderr)
            return 1
        added, receipts = fill(session, user, data, date.today())
        session.commit()
    print(f"Added {added} transactions and {receipts} receipts.")
    return 0
