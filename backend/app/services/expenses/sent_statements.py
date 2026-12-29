"""A statement that an assistant of the member's has read and sends as data, not as a file.

The file stays with the assistant, so nothing here can tell whether a line is really printed
in it. What can be checked is checked before anything is stored: the bank's own totals, the
signs, the days, and that the card is not here already under another name. Every mistake says
where it is, so the assistant corrects it and sends the statement again.
"""

import hashlib
import uuid
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import ExpenseAccount, ExpenseSource, ExpenseTransaction, User
from app.schemas.expenses import ExpenseStatementOperations
from app.services.expenses.banks import KNOWN, bank_of, code_of, list_banks
from app.services.expenses.formats import squeeze
from app.services.expenses.statements import Operation, ParsedStatement, StatementRow

# A bank prints a purchase of the last days of a month in the statement of the next one.
SLACK = timedelta(days=31)
# So many operations of another card on the same days for the same sums are that card.
_SAME = 3

_OUT = {Operation.PURCHASE, Operation.PENDING, Operation.TRANSFER, Operation.CASH}
_IN = {Operation.REFUND, Operation.INCOMING, Operation.REWARD}


@dataclass(frozen=True)
class Mistake:
    """`expected` is what the statement or LifeBase says, `actual` is what was sent."""

    where: tuple[str | int, ...]
    kind: str
    expected: str | None = None
    actual: str | None = None


class WrongError(Exception):
    """Nothing was stored: `mistakes` says what to correct."""

    def __init__(self, mistakes: list[Mistake]) -> None:
        super().__init__()
        self.mistakes = mistakes


def read_sent(
    session: Session, user: User, sent: ExpenseStatementOperations, today: date
) -> ParsedStatement:
    """The statement as if it was read from a file, or `WrongError`."""
    rows = [
        StatementRow(
            date=one.date,
            amount_minor=_minor(one.amount),
            currency=one.currency or sent.currency,
            word="",
            operation=one.operation,
            details=squeeze(one.name),
        )
        for one in sent.operations
    ]
    mistakes = _wrong_rows(sent, rows, today)
    unequal, gap = _against_totals(sent, rows)
    if not sent.as_is:
        mistakes += unequal
    code, title = _card(session, user, sent)
    mistakes += _same_card(session, user, sent, code, rows)
    if mistakes:
        raise WrongError(mistakes)
    return ParsedStatement(
        bank=code,
        title=title,
        last_digits=sent.last_digits,
        first=sent.first,
        last=sent.last,
        rows=rows,
        gap_minor=gap,
        total_currency=sent.currency,
    )


def _minor(amount: Decimal) -> int:
    return int(amount * 100)


def _money(minor: int) -> str:
    return f"{Decimal(minor) / 100:.2f}"


def _wrong_rows(
    sent: ExpenseStatementOperations, rows: Sequence[StatementRow], today: date
) -> list[Mistake]:
    found = []
    if sent.first and sent.last and sent.first > sent.last:
        found.append(Mistake(("last",), "before_first"))
    for index, row in enumerate(rows):
        where = ("operations", index)
        if row.date > today:
            found.append(Mistake((*where, "date"), "future", actual=row.date.isoformat()))
        elif (sent.first and row.date < sent.first - SLACK) or (
            sent.last and row.date > sent.last + SLACK
        ):
            found.append(Mistake((*where, "date"), "outside_period", actual=row.date.isoformat()))
        wrong_sign = _IN if row.amount_minor < 0 else _OUT
        if row.amount_minor == 0:
            found.append(Mistake((*where, "amount"), "zero"))
        elif row.operation in wrong_sign:
            expected = "plus" if row.amount_minor < 0 else "minus"
            found.append(
                Mistake((*where, "amount"), "wrong_sign", expected, _money(row.amount_minor))
            )
    return found


def _against_totals(
    sent: ExpenseStatementOperations, rows: Sequence[StatementRow]
) -> tuple[list[Mistake], int | None]:
    """What does not agree with the bank's totals, and how much is missing. Null when the
    statement has no totals."""
    if (sent.balance_before is None) != (sent.balance_after is None):
        missing = "balance_before" if sent.balance_before is None else "balance_after"
        return [Mistake((missing,), "missing")], None
    ways = [
        _one_way(sent, rows, with_pending=with_pending, refunds_apart=refunds_apart)
        # Banks do not say whether their totals have what is still in process, and whether
        # money that came back is taken off what was spent. Every way of adding is right.
        for with_pending in (True, False)
        for refunds_apart in (True, False)
    ]
    if not ways[0][1]:
        return [], None
    mistakes, gaps = next((way for way in ways if not way[0]), ways[0])
    return mistakes, sum(gap for gap in gaps if gap > 0) or sum(gaps)


def _one_way(
    sent: ExpenseStatementOperations,
    rows: Sequence[StatementRow],
    *,
    with_pending: bool,
    refunds_apart: bool,
) -> tuple[list[Mistake], list[int]]:
    out = came = 0
    for row in rows:
        if row.currency != sent.currency:
            continue
        if row.operation is Operation.PENDING and not with_pending:
            continue
        if row.operation is Operation.REFUND and not refunds_apart or row.amount_minor < 0:
            out -= row.amount_minor
        else:
            came += row.amount_minor
    compared = []
    if sent.total_out is not None:
        compared.append(("total_out", _minor(sent.total_out), out))
    if sent.total_in is not None:
        compared.append(("total_in", _minor(sent.total_in), came))
    gaps = [printed - counted for _, printed, counted in compared]
    if sent.balance_before is not None and sent.balance_after is not None:
        printed, counted = _minor(sent.balance_after), _minor(sent.balance_before) + came - out
        compared.append(("balance_after", printed, counted))
        gaps.append(abs(printed - counted))
    mistakes = [
        Mistake((name,), "sum_mismatch", _money(printed), _money(counted))
        for name, printed, counted in compared
        if printed != counted
    ]
    return mistakes, gaps


def _card(session: Session, user: User, sent: ExpenseStatementOperations) -> tuple[str, str]:
    """How the bank of this card is remembered, and its name. A card that is here already is
    found by its digits or its name, so its operations are not added twice."""
    try:
        uuid.UUID(sent.bank)
        is_id = True
    except ValueError:
        is_id = sent.bank in KNOWN
    if is_id:
        own, code = bank_of(session, user, sent.bank)
        return code, own.name if own else KNOWN[code]
    accounts = list(
        session.scalars(
            select(ExpenseAccount)
            .where(ExpenseAccount.user_id == user.id)
            .order_by(ExpenseAccount.created_at.desc())
        )
    )
    name = squeeze(sent.bank)
    if sent.last_digits:
        for account in accounts:
            if account.last_digits == sent.last_digits:
                return account.bank, account.name
    said = name.casefold()
    names = [
        *((title, code) for code, title in KNOWN.items()),
        *((bank.name, code_of(bank)) for bank in list_banks(session, user)),
        *((account.name, account.bank) for account in accounts),
    ]
    for title, code in names:
        if title.casefold() == said:
            return code, title
    # The prefix of a member's own bank: when they teach the website to read its files under
    # the same name, `banks.add_bank` takes these cards over.
    return f"own:{hashlib.sha256(said.encode()).hexdigest()[:26]}", name


def _same_card(
    session: Session,
    user: User,
    sent: ExpenseStatementOperations,
    code: str,
    rows: Sequence[StatementRow],
) -> list[Mistake]:
    """A new card whose operations are here as another one's: its bank was named in other
    words, or other digits were taken. Added again, everything would count twice."""
    mine = select(ExpenseAccount).where(ExpenseAccount.user_id == user.id)
    accounts = {account.id: account for account in session.scalars(mine)}
    if any((one.bank, one.last_digits) == (code, sent.last_digits) for one in accounts.values()):
        return []
    days = [row.date for row in rows]
    here: dict[uuid.UUID | None, Counter[tuple[date, int, str]]] = {}
    for account_id, day, amount, currency in session.execute(
        select(
            ExpenseTransaction.account_id,
            ExpenseTransaction.date,
            ExpenseTransaction.amount_minor,
            ExpenseTransaction.currency,
        ).where(
            ExpenseTransaction.user_id == user.id,
            ExpenseTransaction.source == ExpenseSource.STATEMENT,
            ExpenseTransaction.account_id.is_not(None),
            ExpenseTransaction.date.between(min(days), max(days)),
        )
    ):
        here.setdefault(account_id, Counter())[day, amount, currency] += 1
    new = Counter((row.date, row.amount_minor, row.currency) for row in rows)
    for account_id, known in here.items():
        same = (new & known).total()
        if account_id and same >= _SAME and same * 2 >= len(rows):
            account = accounts[account_id]
            return [
                Mistake(("bank",), "same_card", account.name, sent.bank),
                Mistake(("last_digits",), "same_card", account.last_digits, sent.last_digits),
            ]
    return []
