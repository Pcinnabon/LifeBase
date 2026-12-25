"""What the section Expenses reminds of."""

from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    ExpenseReceipt,
    ExpenseStatement,
    ExpenseTransaction,
    ReminderRepeat,
    Section,
    User,
)
from app.services.local_dates import local_date
from app.services.reminders.kinds import ReminderKind, Repeating, SinceLast


def _last_day(
    session: Session, user: User, model: type[ExpenseReceipt] | type[ExpenseStatement]
) -> date | None:
    """When the member brought something of this kind last, whatever day it is about."""
    moment = session.scalar(select(func.max(model.created_at)).where(model.user_id == user.id))
    return local_date(user, moment) if moment else None


def last_receipt_on(session: Session, user: User) -> date | None:
    return _last_day(session, user, ExpenseReceipt)


def last_statement_on(session: Session, user: User) -> date | None:
    return _last_day(session, user, ExpenseStatement)


def has_transactions(session: Session, user: User) -> bool:
    """Until the first one the section itself asks for a statement."""
    first = select(ExpenseTransaction.id).where(ExpenseTransaction.user_id == user.id).limit(1)
    return session.scalar(first) is not None


REMINDERS = (
    ReminderKind(
        id="expenses.statement",
        section=Section.EXPENSES,
        trigger=Repeating(repeat=ReminderRepeat.MONTHLY, last=last_statement_on),
        ready=has_transactions,
    ),
    ReminderKind(
        id="expenses.receipts",
        section=Section.EXPENSES,
        trigger=SinceLast(days=7, last=last_receipt_on, never=True),
        ready=has_transactions,
    ),
)
