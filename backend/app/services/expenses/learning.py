"""What a transaction is, and what the section learns from the member.

A row of a statement gets a key: the shop, the person or the bank's operation, without
the parts that change every time. A key the member has answered about has a rule, and the
rule settles the row. A new key becomes a question; one answer settles every row with the
same key, the ones already here and the ones to come.
"""

import re
import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.models import (
    ExpenseCategory,
    ExpenseKind,
    ExpenseProduct,
    ExpenseReceipt,
    ExpenseReceiptItem,
    ExpenseReview,
    ExpenseRule,
    ExpenseTransaction,
    User,
)
from app.models.common import utc_now
from app.services.expenses.formats import cut, hint_category, key_of, load_format, squeeze
from app.services.expenses.statements import FORMATS, Operation, StatementRow


@dataclass(frozen=True)
class Meaning:
    """A row before the member's rules: what the words of the bank say."""

    kind: ExpenseKind
    name: str
    key: str | None
    review: ExpenseReview | None
    pending: bool = False
    cash: bool = False


def _shop(words: dict[str, list[str]], details: str) -> str:
    """ "TOO COFFEE POINT 12 ALMATY KZ" as "COFFEE POINT 12": the city, the country and the
    legal form say nothing about the shop."""
    forms = "|".join(map(re.escape, words["legal"]))
    if quoted := re.search(rf"\b(?:{forms})\s+[\"\u00ab](.+?)[\"\u00bb]", details):
        return squeeze(quoted[1])
    name = squeeze(re.sub(r"[\"'\u00ab\u00bb\u201c\u201d]", " ", details))
    shorter = re.sub(r"\s+[A-Z]{2}$", "", name)
    for city in words["cities"]:
        cityless = re.sub(rf"[\s,>]+{re.escape(city)}\.?$", "", shorter, flags=re.IGNORECASE)
        if cityless != shorter:
            shorter = cityless
            break
    for form in words["legal"]:
        shorter = re.sub(rf"^{re.escape(form)}\s+", "", shorter)
    return shorter.strip(" .,>") or name


def _clean_person(text: str) -> str:
    """A name without account numbers, dates and codes."""
    text = re.sub(
        r"\bKZ[A-Z0-9]{10,}\b|\d{2}\.\d{2}\.\d{4}|[\u2116#]\s*\S+|\*+\d+|\d{5,}", " ", text
    )
    return squeeze(text).strip(" .,:;*")


def meaning_of(bank: str, row: StatementRow) -> Meaning:
    # A member's own bank has no file of words: cities, legal forms and "to my own account"
    # are written the same way by its neighbours.
    words = load_format(bank if bank in FORMATS else FORMATS[0])
    details, out = row.details, row.amount_minor < 0
    label = cut(details or row.word, 200)

    def has(group: str) -> bool:
        return any(part.lower() in details.lower() for part in words[group])

    if row.operation in {Operation.PURCHASE, Operation.PENDING, Operation.REFUND}:
        name = _shop(words, details) or row.word
        # Money back from a shop is a refund, whatever the bank calls it.
        kind = ExpenseKind.EXPENSE if out else ExpenseKind.REFUND
        return Meaning(
            kind,
            cut(name, 200),
            key_of("shop", name),
            ExpenseReview.MERCHANT,
            pending=row.operation is Operation.PENDING,
        )
    if row.operation is Operation.CASH:
        return Meaning(ExpenseKind.TRANSFER, label, None, None, cash=True)
    if row.operation is Operation.OWN:
        return Meaning(ExpenseKind.TRANSFER, label, None, None)
    payer = re.search(words["payer"], details)
    payee = re.search(words["payee"], details)
    if payer and payee and key_of("", payer[1]) == key_of("", payee[1]):
        # To oneself: a deposit, another account.
        return Meaning(ExpenseKind.TRANSFER, label, None, None)
    if not out and (row.operation is Operation.REWARD or has("interest")):
        return Meaning(ExpenseKind.INCOME, label, None, None)
    if has("own"):
        return Meaning(ExpenseKind.TRANSFER, label, None, None)
    if row.operation is Operation.UNKNOWN:
        kind = ExpenseKind.EXPENSE if out else ExpenseKind.INCOME
        name = cut(squeeze(f"{row.word} {details}"), 200)
        return Meaning(kind, name, key_of("word", row.word), ExpenseReview.OPERATION)
    if row.operation in {Operation.TRANSFER, Operation.INCOMING, Operation.OTHER}:
        place = re.search(words["place"], details)
        known = payee if out else payer
        source = known[1] if known else place[1] if place else details
        person = _clean_person(source) or row.word
        # The same friend pays and is paid: these are two questions.
        prefix, review, kind = (
            ("to", ExpenseReview.PERSON, ExpenseKind.TRANSFER)
            if out
            else ("from", ExpenseReview.SENDER, ExpenseKind.TRANSFER)
        )
        return Meaning(kind, cut(person, 200), key_of(prefix, person), review)
    raise AssertionError(row.operation)  # pragma: no cover


def rules_of(session: Session, user: User) -> dict[str, ExpenseRule]:
    return {
        rule.key: rule
        for rule in session.scalars(select(ExpenseRule).where(ExpenseRule.user_id == user.id))
    }


def settle(transaction: ExpenseTransaction, rule: ExpenseRule) -> None:
    """Apply what the member said. A refund stays one: it goes back into the category."""
    transaction.review = None
    transaction.name = rule.name
    transaction.category_id = rule.category_id
    if transaction.kind is not ExpenseKind.REFUND or rule.kind is ExpenseKind.TRANSFER:
        transaction.kind = rule.kind


def learn(
    session: Session, user: User, key: str, about: ExpenseReview, example: ExpenseTransaction
) -> ExpenseRule:
    """A rule from a transaction the member has settled: a receipt and a statement name one
    shop differently, and one answer is enough for both."""
    rule = ExpenseRule(
        user_id=user.id,
        key=key,
        about=about,
        name=example.name,
        kind=ExpenseKind.EXPENSE if example.kind is ExpenseKind.REFUND else example.kind,
        category_id=example.category_id,
    )
    session.add(rule)
    return rule


@dataclass
class Question:
    about: ExpenseReview
    key: str
    name: str
    details: str | None
    count: int
    amount_minor: int
    currency: str
    last_date: date
    suggested_category_id: uuid.UUID | None


@dataclass
class ProductQuestion:
    """A product without a name on the receipt."""

    product_id: uuid.UUID
    seller: str
    date: date
    total_minor: int
    currency: str
    code: str | None


def _by_code(categories: Sequence[ExpenseCategory]) -> dict[str, uuid.UUID]:
    return {row.code: row.id for row in categories if row.code is not None}


def list_questions(
    session: Session,
    user: User,
    categories: Sequence[ExpenseCategory],
    *,
    limit: int,
    offset: int,
) -> tuple[list[Question], int]:
    """What the member has not answered yet, the biggest sums first."""
    row = ExpenseTransaction
    mine = (row.user_id == user.id, row.review.is_not(None), row.key.is_not(None))
    groups = (
        select(
            row.key,
            row.currency,
            func.count().label("times"),
            func.sum(row.amount_minor).label("amount"),
            func.max(row.date).label("last"),
        )
        .where(*mine)
        .group_by(row.key, row.currency)
        .subquery()
    )
    total = session.scalar(select(func.count()).select_from(groups)) or 0
    found = session.execute(
        select(groups)
        .order_by(func.abs(groups.c.amount).desc(), groups.c.key, groups.c.currency)
        .limit(limit)
        .offset(offset)
    ).all()
    keys = {group.key for group in found}
    latest: dict[str, ExpenseTransaction] = {}
    for example in session.scalars(
        select(row).where(*mine, row.key.in_(keys)).order_by(row.date, row.created_at)
    ):
        latest[example.key or ""] = example
    codes = _by_code(categories)
    questions = []
    for group in found:
        example = latest[group.key]
        assert example.review is not None
        hint = hint_category(example.name)
        questions.append(
            Question(
                about=example.review,
                key=group.key,
                name=example.name,
                details=example.details,
                count=group.times,
                amount_minor=int(group.amount),
                currency=group.currency,
                last_date=group.last,
                suggested_category_id=codes.get(hint) if hint else None,
            )
        )
    return questions, total


def count_questions(session: Session, user: User) -> int:
    row = ExpenseTransaction
    pairs = (
        select(row.key, row.currency)
        .where(row.user_id == user.id, row.review.is_not(None), row.key.is_not(None))
        .distinct()
        .subquery()
    )
    return (session.scalar(select(func.count()).select_from(pairs)) or 0) + len(
        unnamed_products(session, user)
    )


def unnamed_products(session: Session, user: User) -> list[ProductQuestion]:
    rows = session.execute(
        select(ExpenseProduct.id, ExpenseReceipt, ExpenseReceiptItem.total_minor)
        .join(ExpenseReceiptItem, ExpenseReceiptItem.product_id == ExpenseProduct.id)
        .join(ExpenseReceipt, ExpenseReceipt.id == ExpenseReceiptItem.receipt_id)
        .where(ExpenseProduct.user_id == user.id, ExpenseProduct.name.is_(None))
        .order_by(ExpenseReceipt.date)
        .limit(500)
    ).all()
    last: dict[uuid.UUID, ProductQuestion] = {}
    for product_id, receipt, total in rows:
        last[product_id] = ProductQuestion(
            product_id, receipt.seller, receipt.date, total, receipt.currency, None
        )
    return list(last.values())


class NothingAskedError(Exception):
    """No transaction and no rule of the member's has this key."""


def answer(
    session: Session,
    user: User,
    *,
    key: str,
    kind: ExpenseKind,
    category_id: uuid.UUID | None,
    name: str | None,
    remember: bool,
) -> int:
    """Settle every open row with the key; with `remember` also the ones to come, and the
    ones an earlier answer settled. Returns how many rows changed."""
    row = ExpenseTransaction
    rule = session.scalars(
        select(ExpenseRule).where(ExpenseRule.user_id == user.id, ExpenseRule.key == key)
    ).one_or_none()
    query = select(row).where(row.user_id == user.id, row.key == key)
    if rule is None or not remember:
        query = query.where(row.review.is_not(None))
    rows = list(session.scalars(query))
    if not rows and rule is None:
        raise NothingAskedError
    about = rule.about if rule else rows[0].review
    assert about is not None
    # Transfers and income have no category of spending.
    if kind not in {ExpenseKind.EXPENSE, ExpenseKind.REFUND}:
        category_id = None
    if rule is None:
        rule = ExpenseRule(user_id=user.id, key=key, about=about, name=rows[0].name)
    rule.kind = kind
    rule.category_id = category_id
    rule.name = name or rule.name
    rule.updated_at = utc_now()
    if remember:
        session.add(rule)
    for transaction in rows:
        settle(transaction, rule)
    session.flush()
    return len(rows)


def forget(session: Session, user: User, rule: ExpenseRule) -> None:
    """The section asks again next time; what is settled stays as it is."""
    session.delete(rule)
    session.flush()


def reopen_category(session: Session, user: User, category_id: uuid.UUID) -> None:
    """Before a category goes: what the rules put into it is asked about again."""
    row = ExpenseTransaction
    for rule in session.scalars(
        select(ExpenseRule).where(
            ExpenseRule.user_id == user.id, ExpenseRule.category_id == category_id
        )
    ).all():
        session.execute(
            update(row)
            .where(row.user_id == user.id, row.key == rule.key, row.category_id == category_id)
            .values(review=rule.about, category_id=None, updated_at=utc_now())
            .execution_options(synchronize_session=False)
        )
        session.delete(rule)
    session.flush()
