"""Body weight per local day. Functions do not commit; every query filters by the member."""

from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import BodyWeight, User
from app.models.common import utc_now
from app.services.local_dates import user_today


class FutureDateError(Exception):
    """The day has not come yet in the member's time zone."""


def put_weight(session: Session, user: User, day: date, weight_kg: float) -> BodyWeight:
    """Record or replace the member's weight for a day (today or earlier)."""
    if day > user_today(user):
        raise FutureDateError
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
