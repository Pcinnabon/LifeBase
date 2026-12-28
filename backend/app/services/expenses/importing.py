"""Adding a parsed statement: the same purchase never counts twice.

- A row of an overlapping statement has the fingerprint of the one already here. A day of
  both statements has the same operations in both, so one of the same sum that is left over
  in each is one operation too, printed or read with other words this time.
- A purchase the bank was still processing gets its final row from the next statement.
- A receipt that came before its statement waits as a transaction of its own; the row of
  the statement takes its place.
"""

import hashlib
from collections import Counter
from dataclasses import dataclass
from datetime import timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models import (
    ExpenseAccount,
    ExpenseReceipt,
    ExpenseSource,
    ExpenseStatement,
    ExpenseTransaction,
    Section,
    User,
)
from app.services.expenses.categories import ensure_categories
from app.services.expenses.formats import cut
from app.services.expenses.learning import Meaning, learn, meaning_of, rules_of, settle
from app.services.expenses.statements import Operation, ParsedStatement, StatementRow
from app.services.profile import open_section

# How far apart the bank's final row and a receipt or a row in process can be.
NEAR = timedelta(days=3)
PENDING_NEAR = timedelta(days=10)


@dataclass
class Imported:
    account: ExpenseAccount
    # Null when every row was here already: nothing to keep, nothing to take back.
    statement: ExpenseStatement | None
    added: int
    repeated: int
    # Added rows the member has to say something about.
    to_review: int


def _account(session: Session, user: User, parsed: ParsedStatement) -> ExpenseAccount:
    account = session.scalars(
        select(ExpenseAccount).where(
            ExpenseAccount.user_id == user.id,
            ExpenseAccount.bank == parsed.bank,
            ExpenseAccount.last_digits == parsed.last_digits,
        )
    ).one_or_none()
    if account is None:
        account = ExpenseAccount(
            user_id=user.id,
            bank=parsed.bank,
            last_digits=parsed.last_digits,
            name=cut(parsed.title, 200),
        )
        session.add(account)
        session.flush()
    return account


def _fingerprint(account: ExpenseAccount, row: StatementRow, meaning: Meaning, number: int) -> str:
    """The same row in every statement that has it. Two equal purchases on one day are the
    first and the second."""
    what = meaning.key or "".join(row.details.lower().split())
    parts = (str(account.id), row.date, row.amount_minor, row.currency, what, number)
    return hashlib.sha256("|".join(map(str, parts)).encode()).hexdigest()


def import_statement(session: Session, user: User, parsed: ParsedStatement) -> Imported:
    open_section(session, user, Section.EXPENSES)
    ensure_categories(session, user)
    account = _account(session, user, parsed)
    days = {row.date for row in parsed.rows}
    first, last = parsed.period
    statement = ExpenseStatement(
        user_id=user.id,
        account_id=account.id,
        period_first=first,
        period_last=last,
        added=0,
        repeated=0,
        unread=len(parsed.lines),
        gap_minor=parsed.gap_minor,
        currency=parsed.currency,
    )
    session.add(statement)
    session.flush()

    seen: Counter[tuple[object, ...]] = Counter()
    rows = []
    for row in parsed.rows:
        meaning = meaning_of(parsed.bank, row)
        same = (row.date, row.amount_minor, row.currency, meaning.key or row.details)
        seen[same] += 1
        rows.append((row, meaning, _fingerprint(account, row, meaning, seen[same])))
    prints = {fingerprint for _, _, fingerprint in rows}

    mine = select(ExpenseTransaction).where(ExpenseTransaction.user_id == user.id)
    here = list(session.scalars(mine.where(ExpenseTransaction.account_id == account.id)))
    known = {one.fingerprint for one in here}
    in_process = [one for one in here if one.pending]
    renamed = [
        one
        for one in here
        if one.fingerprint and one.fingerprint not in prints and one.date in days
    ]
    waiting = list(
        session.scalars(
            mine.where(
                ExpenseTransaction.source == ExpenseSource.RECEIPT,
                ExpenseTransaction.cash.is_(False),
            )
        )
    )
    rules = rules_of(session, user)
    to_review = 0
    for row, meaning, fingerprint in rows:
        if fingerprint in known:
            statement.repeated += 1
            _confirm(in_process, fingerprint, meaning)
            continue
        if _is_renamed(renamed, row):
            statement.repeated += 1
            continue
        known.add(fingerprint)
        transaction = _take(in_process, row, meaning) or _take_receipt(waiting, row)
        if transaction is None:
            transaction = ExpenseTransaction(user_id=user.id)
            session.add(transaction)
            statement.added += 1
        elif transaction.pending:
            statement.repeated += 1
        else:
            statement.added += 1
        answered = transaction.answer_id is not None
        settled_by_hand = transaction.review is None and (
            answered or transaction.category_id is not None
        )
        # An answer that was for once teaches nothing.
        for_once = answered and transaction.key not in rules
        transaction.account_id = account.id
        transaction.statement_id = transaction.statement_id or statement.id
        transaction.source = ExpenseSource.STATEMENT
        transaction.date = row.date
        transaction.amount_minor = row.amount_minor
        transaction.currency = row.currency
        transaction.details = cut(row.details, 1000) or None
        transaction.pending = meaning.pending
        transaction.cash = meaning.cash
        transaction.fingerprint = fingerprint
        transaction.key = meaning.key
        if settled_by_hand:
            if meaning.key and meaning.review and meaning.key not in rules and not for_once:
                rules[meaning.key] = learn(session, user, meaning.key, meaning.review, transaction)
            continue
        transaction.kind = meaning.kind
        transaction.name = meaning.name
        transaction.review = meaning.review
        if meaning.key is not None and (rule := rules.get(meaning.key)):
            settle(transaction, rule)
        if transaction.review is not None:
            to_review += 1
    session.flush()
    result = Imported(account, statement, statement.added, statement.repeated, to_review)
    if not statement.added:
        result.statement = None
        session.execute(
            update(ExpenseTransaction)
            .where(
                ExpenseTransaction.user_id == user.id,
                ExpenseTransaction.statement_id == statement.id,
            )
            .values(statement_id=None)
        )
        session.delete(statement)
        session.flush()
    return result


def _is_renamed(left: list[ExpenseTransaction], row: StatementRow) -> bool:
    for transaction in left:
        if (
            (not transaction.pending or row.operation is Operation.PENDING)
            and transaction.date == row.date
            and transaction.amount_minor == row.amount_minor
            and transaction.currency == row.currency
        ):
            left.remove(transaction)
            return True
    return False


def _confirm(in_process: list[ExpenseTransaction], fingerprint: str, meaning: Meaning) -> None:
    if meaning.pending:
        return
    for transaction in in_process:
        if transaction.fingerprint == fingerprint:
            transaction.pending = False


def _take(
    in_process: list[ExpenseTransaction], row: StatementRow, meaning: Meaning
) -> ExpenseTransaction | None:
    """The purchase that was in process a few days ago and is final now."""
    if meaning.pending:
        return None
    for transaction in in_process:
        if (
            transaction.pending
            and transaction.key == meaning.key
            and transaction.amount_minor == row.amount_minor
            and transaction.currency == row.currency
            and timedelta(0) <= row.date - transaction.date <= PENDING_NEAR
        ):
            in_process.remove(transaction)
            return transaction
    return None


def _take_receipt(
    waiting: list[ExpenseTransaction], row: StatementRow
) -> ExpenseTransaction | None:
    near = [
        transaction
        for transaction in waiting
        if transaction.amount_minor == row.amount_minor
        and transaction.currency == row.currency
        and abs(row.date - transaction.date) <= NEAR
    ]
    if not near:
        return None
    transaction = min(near, key=lambda found: abs(row.date - found.date))
    waiting.remove(transaction)
    return transaction


def delete_statement(session: Session, user: User, statement: ExpenseStatement) -> None:
    """Take back an upload with everything it added. A purchase with a receipt stays: the
    member added that receipt themselves."""
    rows = session.scalars(
        select(ExpenseTransaction).where(
            ExpenseTransaction.user_id == user.id,
            ExpenseTransaction.statement_id == statement.id,
        )
    )
    with_receipts = set(
        session.scalars(
            select(ExpenseReceipt.transaction_id).where(ExpenseReceipt.user_id == user.id)
        )
    )
    for transaction in rows:
        if transaction.id in with_receipts:
            transaction.source = ExpenseSource.RECEIPT
            transaction.statement_id = None
            transaction.account_id = None
            transaction.fingerprint = None
            transaction.pending = False
        else:
            session.delete(transaction)
    session.flush()
    session.delete(statement)
    session.flush()
