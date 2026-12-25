"""What the plan tells the shared reminders: one count, items of past days that nobody
marked. Reminders about a record belong to the section that keeps it."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import User
from app.models.planner import PlanItem, PlanKind, PlanStatus
from app.services.local_dates import user_today
from app.services.planner.items import done_by


def unsettled(session: Session, user: User) -> int:
    """Items of the days before today that are neither done, nor moved, nor skipped."""
    return (
        session.scalar(
            select(func.count())
            .select_from(PlanItem)
            .where(
                done_by(user),
                PlanItem.status == PlanStatus.PLANNED,
                PlanItem.day < user_today(user),
                PlanItem.fixed_day.is_(False),
                PlanItem.kind != PlanKind.WORK,
            )
        )
        or 0
    )
