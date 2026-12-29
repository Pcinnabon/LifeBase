"""What the section Health reminds of."""

from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import BodyWeight, ReminderImportance, ReminderRepeat, Section, User
from app.services.reminders.kinds import ReminderKind, Repeating


def last_weight_on(session: Session, user: User) -> date | None:
    return session.scalar(select(func.max(BodyWeight.date)).where(BodyWeight.user_id == user.id))


REMINDERS = (
    ReminderKind(
        id="health.weight",
        section=Section.HEALTH,
        trigger=Repeating(
            repeat=ReminderRepeat.DAILY, last=last_weight_on, repeats=tuple(ReminderRepeat)
        ),
        importance=ReminderImportance.HIGH,
    ),
)
