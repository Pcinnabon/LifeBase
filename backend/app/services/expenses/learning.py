"""What a transaction is, and what the section learns from the member.

A row of a statement gets a key: the shop, the person or the bank's operation, without
the parts that change every time. A key the member has answered about has a rule, and the
rule settles the row. A new key becomes a question; one answer settles every row with the
same key, the ones already here and the ones to come.
"""

import re
import uuid
from collections import Counter, defaultdict
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date
from typing import Any

from sqlalchemy import ColumnElement, case, func, select, update
from sqlalchemy.orm import Session, aliased

from app.models import (
    ExpenseCategory,
    ExpenseKind,
    ExpenseReceipt,
    ExpenseReview,
    ExpenseRule,
    ExpenseSource,
    ExpenseTransaction,
    User,
)
from app.models.common import utc_now
from app.services.expenses.categories import ensure_categories
from app.services.expenses.formats import cut, hint_category, key_of, load_format, shop_key, squeeze
from app.services.expenses.statements import FORMATS, Operation, StatementRow

# Every withdrawal is one question: the answer is a habit, not a place.
CASH_KEY = "cash:"
SPENDING = (ExpenseKind.EXPENSE, ExpenseKind.REFUND)
# Transactions a question shows one by one; more than that nobody compares.
MAX_ASKED = 50


@dataclass(frozen=True)
class Meaning:
    """A row before the member's rules: what the words of the bank say."""

    kind: ExpenseKind
    name: str
    key: str | None
    review: ExpenseReview | None
    pending: bool = False
    cash: bool = False


def _shop(words: dict[str, Any], details: str) -> str:
    """ "TOO COFFEE POINT 12 ALMATY KZ" as "COFFEE POINT 12": the city, the country and the
    legal form say nothing about the shop. Money back is about the shop it came from."""
    for prefix in words["back"]:
        if details.lower().startswith(prefix.lower()):
            details = details[len(prefix) :].strip(" .,:") or details
            break
    forms = "|".join(map(re.escape, words["legal"]))
    if quoted := re.search(rf"\b(?:{forms})\s+[\"\u00ab](.+?)[\"\u00bb]", details):
        return squeeze(quoted[1])
    name = squeeze(re.sub(r"[\"'\u00ab\u00bb\u201c\u201d]", " ", details))
    shorter = re.sub(r"\s+[A-Z]{2}$", "", name)
    for city in words["cities"]:
        cityless = re.sub(
            rf"[\s,>]+(?:[Gg\u0413\u0433]\.\s?)?{re.escape(city)}\.?$",
            "",
            shorter,
            flags=re.IGNORECASE,
        )
        if cityless != shorter:
            shorter = cityless
            break
    for form in words["legal"]:
        shorter = re.sub(rf"^{re.escape(form)}\s+", "", shorter)
    return shorter.strip(" .,>") or name


# What tells two people apart when there is no name, or only a short one: a phone, a card, an
# account. The numbers of contracts and of the transfer itself change every time.
_PHONE = r"(?<!\d)(?:\+?7|8)(7\d{9})(?!\d)"
_CARD = r"[*\u2022]+\s?(\d{4})(?!\d)"
_ACCOUNT = r"\b(KZ[A-Z0-9]{18})\b"


@dataclass(frozen=True)
class Person:
    """The other side of a transfer. The name is shown; the words and the last digits of
    numbers recognize them next time."""

    name: str
    words: str
    numbers: tuple[str, ...] = ()

    def key(self, prefix: str) -> str:
        return " ".join([key_of(prefix, self.words)[:200], *self.numbers])


def _person(words: dict[str, Any], row_word: str, details: str, out: bool) -> Person:
    """Who was paid, or who paid. To ask twice about one person is better than to take two
    people for one."""
    payer, payee = re.search(words["payer"], details), re.search(words["payee"], details)
    known, other = (payee, payer) if out else (payer, payee)
    if not known and (place := re.search(words["place"], details)):
        name = _clean_person(place[1]) or row_word
        return Person(name, name)
    name = _clean_person(known[1] if known else details) or row_word
    if known and not re.search(words["bank_name"], name, re.IGNORECASE):
        return Person(name, name)
    # The other side is only a bank, or nobody is named at all.
    known_by = name
    if known:
        inside = re.search(words["person"], details)
        person = _clean_person(inside[1]) if inside else ""
        if person and not (other and not out and _is_short_for(person, other[1])):
            name = known_by = person
        elif purpose := re.search(words["purpose"], details):
            # Codes are of this transfer only.
            said = re.sub(r"\S*[\d_]\S*", " ", purpose[1])
            known_by = f"{name} {said}"
    ends = {
        found[-4:]
        for numbers in (_PHONE, _CARD, _ACCOUNT)
        for found in re.findall(numbers, details)
    }
    return Person(name, known_by, tuple(sorted(ends)))


def _is_short_for(short: str, full: str) -> bool:
    """Whether the first is the second with the surname hidden: Anna K and Kim Anna."""
    names = re.findall(r"[^\W\d_]+", full.lower())
    return all(
        any(name.startswith(part) for name in names)
        for part in re.findall(r"[^\W\d_]+", short.lower())
    )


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
            shop_key(name),
            ExpenseReview.MERCHANT,
            pending=row.operation is Operation.PENDING,
        )
    if row.operation is Operation.CASH:
        # Spent at once, or written down purchase by purchase? The member says.
        return Meaning(ExpenseKind.TRANSFER, label, CASH_KEY, ExpenseReview.CASH, cash=True)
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
        # Nothing is spent or earned by a word the section does not know until it is told.
        name = cut(squeeze(": ".join(filter(None, (row.word, details)))), 200)
        key = key_of("word", row.word)
        return Meaning(ExpenseKind.TRANSFER, name, key, ExpenseReview.OPERATION)
    if row.operation in {Operation.TRANSFER, Operation.INCOMING, Operation.OTHER}:
        person = _person(words, row.word, details, out)
        # The same friend pays and is paid: these are two questions.
        prefix, review = ("to", ExpenseReview.PERSON) if out else ("from", ExpenseReview.SENDER)
        return Meaning(ExpenseKind.TRANSFER, cut(person.name, 200), person.key(prefix), review)
    raise AssertionError(row.operation)  # pragma: no cover


def rules_of(session: Session, user: User) -> dict[str, ExpenseRule]:
    return {
        rule.key: rule
        for rule in session.scalars(select(ExpenseRule).where(ExpenseRule.user_id == user.id))
    }


def about_of(key: str | None) -> ExpenseReview:
    """What a question or a rule with this key is about."""
    prefix = (key or "").partition(":")[0]
    return {
        "to": ExpenseReview.PERSON,
        "from": ExpenseReview.SENDER,
        "word": ExpenseReview.OPERATION,
        "cash": ExpenseReview.CASH,
    }.get(prefix, ExpenseReview.MERCHANT)


def settle(transaction: ExpenseTransaction, rule: ExpenseRule) -> None:
    """Apply what the member said. A refund stays one: it goes back into the category."""
    transaction.review = None
    if rule.about not in {ExpenseReview.CASH, ExpenseReview.OPERATION}:
        # Those keys hold many different operations; each keeps its own name.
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


@dataclass(frozen=True)
class Asked:
    """A transaction of a question."""

    id: uuid.UUID
    date: date
    amount_minor: int
    details: str | None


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
    transactions: list[Asked]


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
    """What the member has not answered yet: first what does not count until it is answered,
    then the shops, each from the biggest sum."""
    row = ExpenseTransaction
    mine = (row.user_id == user.id, row.review.is_not(None), row.key.is_not(None))
    groups = (
        select(
            row.key,
            row.currency,
            func.max(case((row.review == ExpenseReview.MERCHANT, 1), else_=0)).label("counted"),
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
        .order_by(
            groups.c.counted,
            func.abs(groups.c.amount).desc(),
            groups.c.key,
            groups.c.currency,
        )
        .limit(limit)
        .offset(offset)
    ).all()
    keys = {group.key for group in found}
    open_rows: dict[tuple[str | None, str], list[ExpenseTransaction]] = defaultdict(list)
    for one in session.scalars(
        select(row).where(*mine, row.key.in_(keys)).order_by(row.date, row.created_at, row.id)
    ):
        open_rows[one.key, one.currency].append(one)
    codes = _by_code(categories)
    questions = []
    for group in found:
        rows = open_rows[group.key, group.currency]
        example = rows[-1]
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
                transactions=[
                    Asked(one.id, one.date, one.amount_minor, one.details)
                    for one in rows[-MAX_ASKED:]
                ],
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
    return session.scalar(select(func.count()).select_from(pairs)) or 0


class NothingAskedError(Exception):
    """No open question of the member's has this key, or no answer this id."""


class NoCategoryError(Exception):
    """Spending needs a category, unless it is a shop's."""


@dataclass(frozen=True)
class Answered:
    id: uuid.UUID
    updated: int


def _rule_of(session: Session, user: User, key: str) -> ExpenseRule | None:
    return session.scalars(
        select(ExpenseRule).where(ExpenseRule.user_id == user.id, ExpenseRule.key == key)
    ).one_or_none()


def _set_rule(
    session: Session,
    user: User,
    rule: ExpenseRule,
    kind: ExpenseKind,
    category_id: uuid.UUID | None,
    name: str | None,
) -> None:
    """Put an answer into a rule, also into one that is not kept."""
    if (
        kind is ExpenseKind.EXPENSE
        and category_id is None
        # A shop may stay without one: a purchase is spending whatever was bought.
        and rule.about is not ExpenseReview.MERCHANT
    ):
        if rule.about is not ExpenseReview.CASH:
            raise NoCategoryError
        # What cash was spent on nobody knows; a member can have deleted this category.
        category_id = _by_code(ensure_categories(session, user)).get("other")
    rule.kind = kind
    # Transfers and income have no category of spending.
    rule.category_id = category_id if kind in SPENDING else None
    rule.name = name or rule.name
    rule.answered_at = rule.updated_at = utc_now()


def answer(
    session: Session,
    user: User,
    *,
    key: str,
    kind: ExpenseKind,
    category_id: uuid.UUID | None,
    name: str | None = None,
    note: str | None = None,
    remember: bool = True,
    transaction_id: uuid.UUID | None = None,
) -> Answered:
    """Settle every open row with the key, or only one of them. With `remember` the ones to
    come are settled the same way. What was settled before never changes here."""
    row = ExpenseTransaction
    query = select(row).where(row.user_id == user.id, row.key == key, row.review.is_not(None))
    if transaction_id is not None:
        query = query.where(row.id == transaction_id)
    rows = list(session.scalars(query.order_by(row.date, row.created_at)))
    if not rows:
        raise NothingAskedError
    answer_id = uuid.uuid4()
    rule = _rule_of(session, user, key) if remember else None
    if rule is None:
        rule = ExpenseRule(user_id=user.id, key=key, about=about_of(key), name=rows[-1].name)
    _set_rule(session, user, rule, kind, category_id, name)
    if remember:
        rule.answer_id = answer_id
        session.add(rule)
    for transaction in rows:
        settle(transaction, rule)
        transaction.answer_id = answer_id
        if note is not None:
            transaction.note = note or None
    session.flush()
    return Answered(answer_id, len(rows))


def take_back(session: Session, user: User, answer_id: uuid.UUID) -> None:
    """Undo an answer: its transactions are asked about again, and what it taught is
    forgotten. Those the member has corrected since then stay."""
    row = ExpenseTransaction
    rows = session.scalars(
        select(row).where(row.user_id == user.id, row.answer_id == answer_id)
    ).all()
    rules = session.scalars(
        select(ExpenseRule).where(
            ExpenseRule.user_id == user.id, ExpenseRule.answer_id == answer_id
        )
    ).all()
    if not rows and not rules:
        raise NothingAskedError
    for transaction in rows:
        about = about_of(transaction.key)
        transaction.review = about
        transaction.category_id = None
        transaction.answer_id = None
        transaction.kind = ExpenseKind.TRANSFER
        if about is ExpenseReview.MERCHANT:
            is_refund = transaction.amount_minor > 0
            transaction.kind = ExpenseKind.REFUND if is_refund else ExpenseKind.EXPENSE
        transaction.name = _printed_name(session, user, transaction) or transaction.name
    for rule in rules:
        session.delete(rule)
    session.flush()


def _printed_name(session: Session, user: User, transaction: ExpenseTransaction) -> str:
    """The name before the member gave another: from the statement, or from the receipt."""
    words, about = load_format(FORMATS[0]), about_of(transaction.key)
    if transaction.source is ExpenseSource.RECEIPT:
        seller = select(ExpenseReceipt.seller).where(
            ExpenseReceipt.user_id == user.id, ExpenseReceipt.transaction_id == transaction.id
        )
        return session.scalar(seller) or ""
    details = transaction.details or ""
    if about is ExpenseReview.MERCHANT:
        return cut(_shop(words, details), 200)
    if about in {ExpenseReview.PERSON, ExpenseReview.SENDER}:
        return cut(_person(words, "", details, transaction.amount_minor < 0).name, 200)
    return ""


# ---- Answers that were given ----


def _is_twin(
    one: type[ExpenseRule] | ExpenseRule, other: type[ExpenseRule]
) -> tuple[ColumnElement[bool], ...]:
    """A receipt and a statement name one shop differently, so it has two rules. While they
    say the same, they are one answer for the member."""
    return (
        other.user_id == one.user_id,
        other.about == ExpenseReview.MERCHANT,
        other.about == one.about,
        other.name == one.name,
        other.kind == one.kind,
        other.category_id.is_not_distinct_from(one.category_id),
    )


def answers_of(user: User) -> tuple[ColumnElement[bool], ...]:
    """The member's rules, each answer once: of twins the one of the statement."""
    twin = aliased(ExpenseRule)
    has_better = select(twin.id).where(*_is_twin(ExpenseRule, twin), twin.key > ExpenseRule.key)
    return ExpenseRule.user_id == user.id, ~has_better.exists()


def _twins(session: Session, user: User, rule: ExpenseRule) -> Sequence[ExpenseRule]:
    return session.scalars(
        select(ExpenseRule).where(
            ExpenseRule.user_id == user.id,
            *_is_twin(rule, ExpenseRule),
            ExpenseRule.id != rule.id,
        )
    ).all()


def _held(
    user: User, key: str, kind: ExpenseKind, category_id: uuid.UUID | None
) -> tuple[ColumnElement[bool], ...]:
    """Settled transactions of the key that still hold this answer: one the member has
    corrected by hand is not among them."""
    row = ExpenseTransaction
    return (
        row.user_id == user.id,
        row.key == key,
        row.review.is_(None),
        row.kind.in_(SPENDING if kind in SPENDING else (kind,)),
        row.category_id == category_id,
    )


def count_alike(session: Session, user: User, transaction: ExpenseTransaction) -> int:
    """Other transactions of the same shop or person with the same answer."""
    row = ExpenseTransaction
    if transaction.key is None or transaction.review is not None:
        return 0
    held = _held(user, transaction.key, transaction.kind, transaction.category_id)
    alike = select(func.count()).select_from(row).where(*held, row.id != transaction.id)
    return session.scalar(alike) or 0


def learn_from(
    session: Session,
    user: User,
    transaction: ExpenseTransaction,
    *,
    before: tuple[ExpenseKind, uuid.UUID | None],
    past: bool,
) -> None:
    """The member has corrected a transaction and wants the same for the next ones."""
    assert transaction.key is not None
    rule = _rule_of(session, user, transaction.key) or learn(
        session, user, transaction.key, about_of(transaction.key), transaction
    )
    change_rule(
        session,
        user,
        rule,
        kind=_one_kind(transaction.kind),
        category_id=transaction.category_id,
        name=transaction.name,
        past=past,
        before=before,
    )


def settled_by(session: Session, user: User, rules: Sequence[ExpenseRule]) -> dict[uuid.UUID, int]:
    """How many transactions hold each answer."""
    row = ExpenseTransaction
    keys = {
        rule.id: [rule.key, *(one.key for one in _twins(session, user, rule))] for rule in rules
    }
    counts: Counter[tuple[str | None, ExpenseKind, uuid.UUID | None]] = Counter()
    for key, kind, category_id, count in session.execute(
        select(row.key, row.kind, row.category_id, func.count())
        .where(
            row.user_id == user.id,
            row.key.in_([key for found in keys.values() for key in found]),
            row.review.is_(None),
        )
        .group_by(row.key, row.kind, row.category_id)
    ):
        counts[key, _one_kind(kind), category_id] += count
    return {
        rule.id: sum(
            counts[key, _one_kind(rule.kind), rule.category_id] for key in set(keys[rule.id])
        )
        for rule in rules
    }


def _one_kind(kind: ExpenseKind) -> ExpenseKind:
    """A refund holds the same answer as the purchase."""
    return ExpenseKind.EXPENSE if kind is ExpenseKind.REFUND else kind


def change_rule(
    session: Session,
    user: User,
    rule: ExpenseRule,
    *,
    kind: ExpenseKind,
    category_id: uuid.UUID | None,
    name: str | None = None,
    past: bool = False,
    before: tuple[ExpenseKind, uuid.UUID | None] | None = None,
) -> int:
    """Another answer. It works for open transactions and the ones to come; with `past` also
    for those that hold the old one: the rule's, or `before`. Returns how many past ones
    changed."""
    twins = _twins(session, user, rule)
    answer = (kind, category_id, name, past, before)
    return sum(_change(session, user, one, *answer) for one in [rule, *twins])


def _change(
    session: Session,
    user: User,
    rule: ExpenseRule,
    kind: ExpenseKind,
    category_id: uuid.UUID | None,
    name: str | None,
    past: bool,
    before: tuple[ExpenseKind, uuid.UUID | None] | None,
) -> int:
    row = ExpenseTransaction
    held = _held(user, rule.key, *(before or (rule.kind, rule.category_id)))
    changed = list(session.scalars(select(row).where(*held))) if past else []
    _set_rule(session, user, rule, kind, category_id, name)
    rule.answer_id = None
    waiting = session.scalars(
        select(row).where(row.user_id == user.id, row.key == rule.key, row.review.is_not(None))
    )
    for transaction in [*changed, *waiting]:
        settle(transaction, rule)
        transaction.answer_id = None
    session.flush()
    return len(changed)


def forget(session: Session, user: User, rule: ExpenseRule) -> None:
    """The section asks again next time; what is settled stays as it is."""
    for one in [rule, *_twins(session, user, rule)]:
        session.delete(one)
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
