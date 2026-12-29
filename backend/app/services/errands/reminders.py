"""What the section Personal reminds of (services/reminders/).

An errand reminds whoever does it. How often follows from its importance and its day; the
settings, "later" and switching it off belong to the reminders all sections share.
"""

from datetime import date, timedelta

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models import Errand, ErrandSeries, ErrandStatus, ReminderImportance, Section, User
from app.services.errands import repeats
from app.services.errands.access import to_do
from app.services.errands.plan import ref_of
from app.services.local_dates import local_date
from app.services.reminders.kinds import (
    ByRecords,
    ReminderKind,
    ReminderRecord,
    Waiting,
)

# How far ahead a day is of interest.
AHEAD = timedelta(days=30)


def errands_to_do(session: Session, user: User, today: date) -> list[ReminderRecord]:
    """The member's own errands, and those of friends they have said "I will" to."""
    rows = session.execute(
        select(Errand, ErrandSeries)
        .outerjoin(ErrandSeries, ErrandSeries.id == Errand.series_id)
        .where(
            Errand.status == ErrandStatus.OPEN,
            to_do(user),
            or_(Errand.assignee_user_id.is_(None), Errand.accepted.is_(True)),
            or_(Errand.on_date.is_(None), Errand.on_date <= today + AHEAD),
        )
    )
    return [
        ReminderRecord(
            # The same as in the plan of a day, so one errand is never shown twice.
            ref=ref_of(errand.id),
            title=errand.title,
            importance=ReminderImportance(errand.importance.value),
            due_on=_day(errand, series, today),
            created_on=local_date(user, errand.created_at),
        )
        for errand, series in rows
    ]


def _day(errand: Errand, series: ErrandSeries | None, today: date) -> date | None:
    """Nobody has opened the section since the next day of a series came: that day counts,
    though the errand itself is brought up to date only when it is opened."""
    if series is None or errand.on_date is None or errand.on_date >= today:
        return errand.on_date
    return repeats.came_since(series, errand, today) or errand.on_date


def errands_to_answer(session: Session, user: User) -> int:
    """Given to the member by a friend and not answered yet."""
    waiting = select(func.count()).where(
        Errand.status == ErrandStatus.OPEN,
        Errand.assignee_user_id == user.id,
        Errand.accepted.is_(False),
    )
    return session.scalar(waiting) or 0


REMINDERS = (
    ReminderKind(
        id="personal.asked",
        section=Section.PERSONAL,
        trigger=Waiting(count=errands_to_answer),
        importance=ReminderImportance.HIGH,
    ),
    ReminderKind(
        id="personal.errand",
        section=Section.PERSONAL,
        trigger=ByRecords(records=errands_to_do),
    ),
)
