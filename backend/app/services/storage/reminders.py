"""What the section Storage reminds of."""

from datetime import date, timedelta

from sqlalchemy.orm import Session

from app.models import ReminderImportance, Section, User
from app.services.household import household_of
from app.services.local_dates import local_date, user_today
from app.services.reminders.kinds import (
    ByRecords,
    ReminderKind,
    ReminderRecord,
    Waiting,
)
from app.services.storage import receipts, shopping, stock

AHEAD = timedelta(days=30)
# What was good until last week is either eaten or thrown away: no use in reminding.
PAST = timedelta(days=3)


def expiring(session: Session, user: User, today: date) -> list[ReminderRecord]:
    """What spoils within a month: the first day of every item."""
    household = household_of(session, user)
    if household is None:
        return []
    return [
        ReminderRecord(
            ref=f"stock:{state.item.id}",
            title=state.item.name,
            due_on=state.expires_on,
            created_on=local_date(user, state.item.created_at),
        )
        for state in stock.list_states(session, household, today)
        if state.expires_on is not None and today - PAST <= state.expires_on <= today + AHEAD
    ]


def _running_out(session: Session, user: User, *, by_order: bool) -> int:
    household = household_of(session, user)
    if household is None:
        return 0
    lines = shopping.list_shopping(session, household, user_today(user), by_order=by_order)
    return sum(
        1 for line in lines if line.reason is shopping.ShoppingReason.LOW and not line.checked
    )


def running_out(session: Session, user: User) -> int:
    """How many items are low and not in the cart yet."""
    return _running_out(session, user, by_order=False)


def to_order(session: Session, user: User) -> int:
    """How many items are low and not ordered yet."""
    return _running_out(session, user, by_order=True)


def to_check(session: Session, user: User) -> list[str]:
    """The items that were not bought for longer than usual: is there still some?"""
    household = household_of(session, user)
    if household is None:
        return []
    today = user_today(user)
    states = stock.list_states(session, household, today)
    return [state.item.name for state in stock.to_check(states, today)]


def receipt_rows(session: Session, user: User) -> int:
    """How many purchases of the member's receipts wait for a word on what they are."""
    return receipts.count_open(session, user)[1]


REMINDERS = (
    ReminderKind(
        id="storage.expiry",
        section=Section.STORAGE,
        trigger=ByRecords(records=expiring, days_before=1),
    ),
    ReminderKind(
        id="storage.receipts",
        section=Section.STORAGE,
        trigger=Waiting(count=receipt_rows),
    ),
    ReminderKind(
        id="storage.low",
        section=Section.STORAGE,
        trigger=Waiting(count=running_out),
        importance=ReminderImportance.LOW,
    ),
    ReminderKind(
        id="storage.check",
        section=Section.STORAGE,
        trigger=Waiting(count=to_check),
        importance=ReminderImportance.LOW,
    ),
    ReminderKind(
        id="storage.order",
        section=Section.STORAGE,
        trigger=Waiting(count=to_order),
        importance=ReminderImportance.LOW,
    ),
)
