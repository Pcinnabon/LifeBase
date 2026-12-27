"""Statements that wait for an assistant.

A file of a member is never kept, with this one exception: they hand a statement to their
assistant, and the assistant works in small steps, each of them a request of its own. The
file stays until it is added, taken back or a day old. Functions do not commit.
"""

import uuid
from datetime import datetime, timedelta

from sqlalchemy import ColumnElement, delete, func, select
from sqlalchemy.orm import Session

from app.models import ExpenseWaitingStatement, User
from app.models.common import utc_now
from app.models.expense import EXPENSE_NAME_MAX_LENGTH
from app.services.expenses.statements import StatementError, read_pdf
from app.services.expenses.sums import hide_numbers

KEEP_FOR = timedelta(days=1)
MAX_WAITING = 10
# Of the words of a file in one answer: an assistant reads long ones in parts.
MAX_TEXT = 20_000


class WaitingMissingError(Exception):
    """No such file of the member's: added, taken back or too old."""


class WaitingLimitError(Exception):
    pass


def _mine(user: User) -> tuple[ColumnElement[bool], ...]:
    return (
        ExpenseWaitingStatement.user_id == user.id,
        ExpenseWaitingStatement.expires_at > utc_now(),
    )


def keep(
    session: Session, user: User, *, name: str, bank: str | None, data: bytes
) -> ExpenseWaitingStatement:
    if not data.startswith(b"%PDF"):
        raise StatementError
    session.execute(
        delete(ExpenseWaitingStatement).where(
            ExpenseWaitingStatement.user_id == user.id,
            ExpenseWaitingStatement.expires_at <= utc_now(),
        )
    )
    if list_waiting(session, user, limit=1, offset=0)[1] >= MAX_WAITING:
        raise WaitingLimitError
    row = ExpenseWaitingStatement(
        user_id=user.id,
        name=name.strip()[:EXPENSE_NAME_MAX_LENGTH] or "statement.pdf",
        bank=bank,
        data=data,
        expires_at=utc_now() + KEEP_FOR,
    )
    session.add(row)
    session.flush()
    return row


def list_waiting(
    session: Session, user: User, *, limit: int, offset: int
) -> tuple[list[ExpenseWaitingStatement], int]:
    where = _mine(user)
    total = session.scalar(select(func.count()).select_from(ExpenseWaitingStatement).where(*where))
    rows = session.scalars(
        select(ExpenseWaitingStatement)
        .where(*where)
        .order_by(ExpenseWaitingStatement.created_at.desc(), ExpenseWaitingStatement.id)
        .limit(limit)
        .offset(offset)
    )
    return list(rows), total or 0


def get_waiting(session: Session, user: User, waiting_id: uuid.UUID) -> ExpenseWaitingStatement:
    row = session.scalars(
        select(ExpenseWaitingStatement).where(
            ExpenseWaitingStatement.id == waiting_id,
            *_mine(user),
        )
    ).one_or_none()
    if row is None:
        raise WaitingMissingError
    return row


def text_of(data: bytes) -> str:
    """The words of the file as the section reads them, without numbers of accounts and
    cards: an assistant does not need them to find an operation."""
    return hide_numbers("\n".join(page.text for page in read_pdf(data)))


def purge(session: Session, now: datetime | None = None) -> int:
    result = session.execute(
        delete(ExpenseWaitingStatement).where(
            ExpenseWaitingStatement.expires_at <= (now or utc_now())
        )
    )
    return int(getattr(result, "rowcount", 0) or 0)
