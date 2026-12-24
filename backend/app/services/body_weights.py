"""Body weight per local day and the goal: the section Health. Functions do not commit;
every query filters by the member."""

from dataclasses import dataclass
from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import BodyWeight, BodyWeightGoal, Section, User
from app.models.common import utc_now
from app.schemas.body_weights import BodyWeightPeriod
from app.services.local_dates import user_today
from app.services.profile import set_completed_section_setups, set_enabled_sections


class FutureDateError(Exception):
    """The day has not come yet in the member's time zone."""


def _open_health(session: Session, user: User) -> None:
    """Turn the section on and end its first use: whoever records a weight or a goal has
    to find it again, whatever client it came from."""
    if Section.HEALTH not in user.enabled_sections:
        set_enabled_sections(session, user, [*user.enabled_sections, Section.HEALTH])
    if Section.HEALTH not in user.completed_section_setups:
        set_completed_section_setups(
            session, user, [*user.completed_section_setups, Section.HEALTH]
        )


def put_weight(
    session: Session, user: User, day: date, weight_kg: float, *, moved_from: date | None = None
) -> BodyWeight:
    """Record or replace the member's weight for a day (today or earlier). A record that
    was made for a wrong day leaves it (`moved_from`)."""
    if day > user_today(user):
        raise FutureDateError
    if moved_from is not None and moved_from != day:
        # Nothing there: the same request came twice.
        former = get_weight(session, user, moved_from)
        if former is not None:
            session.delete(former)
    _open_health(session, user)
    row = get_weight(session, user, day)
    if row is None:
        row = BodyWeight(user_id=user.id, date=day, weight_kg=weight_kg)
        session.add(row)
    else:
        row.weight_kg = weight_kg
        row.updated_at = utc_now()
    session.flush()
    return row


def get_weight(session: Session, user: User, day: date) -> BodyWeight | None:
    return session.scalars(
        select(BodyWeight).where(BodyWeight.user_id == user.id, BodyWeight.date == day)
    ).one_or_none()


def list_weights(
    session: Session, user: User, *, limit: int, offset: int
) -> tuple[list[BodyWeight], int]:
    """The member's weights, newest day first."""
    where = BodyWeight.user_id == user.id
    total = session.scalar(select(func.count()).select_from(BodyWeight).where(where)) or 0
    rows = session.scalars(
        select(BodyWeight).where(where).order_by(BodyWeight.date.desc()).limit(limit).offset(offset)
    ).all()
    return list(rows), total


def get_goal(session: Session, user: User) -> BodyWeightGoal | None:
    return session.scalars(
        select(BodyWeightGoal).where(BodyWeightGoal.user_id == user.id)
    ).one_or_none()


def put_goal(session: Session, user: User, weight_kg: float) -> BodyWeightGoal:
    """Set or replace the member's goal weight."""
    _open_health(session, user)
    goal = get_goal(session, user)
    if goal is None:
        goal = BodyWeightGoal(user_id=user.id, weight_kg=weight_kg)
        session.add(goal)
    else:
        goal.weight_kg = weight_kg
        goal.updated_at = utc_now()
    session.flush()
    return goal


PERIOD_DAYS = {
    BodyWeightPeriod.MONTH: 30,
    BodyWeightPeriod.QUARTER: 91,
    BodyWeightPeriod.YEAR: 365,
}


@dataclass(frozen=True)
class WeightStats:
    first: date
    last: date
    points: list[BodyWeight]
    change_kg: float | None
    min_kg: float | None
    max_kg: float | None
    latest: BodyWeight | None
    previous: BodyWeight | None
    goal_kg: float | None
    to_goal_kg: float | None


def weight_stats(
    session: Session, user: User, period: BodyWeightPeriod, today: date
) -> WeightStats:
    """The member's weights in a period ending today, its change (last minus first),
    lowest and highest, the latest two weights and the distance to the goal."""
    mine = BodyWeight.user_id == user.id
    newest = session.scalars(
        select(BodyWeight)
        .where(mine, BodyWeight.date <= today)
        .order_by(BodyWeight.date.desc())
        .limit(2)
    ).all()
    latest = newest[0] if newest else None
    previous = newest[1] if len(newest) > 1 else None

    if period is BodyWeightPeriod.ALL:
        earliest = session.scalar(select(func.min(BodyWeight.date)).where(mine))
        first = min(earliest, today) if earliest is not None else today
    else:
        first = today - timedelta(days=PERIOD_DAYS[period] - 1)
    points = list(
        session.scalars(
            select(BodyWeight)
            .where(mine, BodyWeight.date >= first, BodyWeight.date <= today)
            .order_by(BodyWeight.date)
        ).all()
    )
    values = [point.weight_kg for point in points]

    goal = get_goal(session, user)
    goal_kg = goal.weight_kg if goal is not None else None
    return WeightStats(
        first=first,
        last=today,
        points=points,
        change_kg=round(values[-1] - values[0], 2) if values else None,
        min_kg=min(values) if values else None,
        max_kg=max(values) if values else None,
        latest=latest,
        previous=previous,
        goal_kg=goal_kg,
        to_goal_kg=(
            round(goal_kg - latest.weight_kg, 2)
            if goal_kg is not None and latest is not None
            else None
        ),
    )
